// Магазин мерчу Black Bear Dojo: каталог, замовлення, оплата через Monobank (еквайринг),
// керування товарами й замовленнями в адмінці. Мерч — фізичний товар, тому оплата йде повз
// покупки App Store (правило 3.1.5(a)), так само на сайті й у додатку.
import crypto from 'crypto';
import fetch from 'node-fetch';
import rateLimit from 'express-rate-limit';
import { grossUp, parseFeePercent, payReturnUrl } from '../_shared/card-fee.js';
import { DOGI_LINES, cleanDogiName, dogiQuote, type DogiChoice, type DogiExtras, type DogiLine } from '../_shared/dogi.js';
import { GEAR_IDS, GEAR_PRICES, GEAR_PRICE_ROWS, SHOP_CATEGORIES, cleanGear, goodsItems, merchQuote, type GearPrices } from '../_shared/gear.js';
import { sendPushToRole } from '../_shared/web-push.js';

type Deps = {
  app: any;
  pool: any;
  requireAuth: any;
  requireAdmin: any;
  sendTelegramMessage: (text: string) => Promise<any>;
  verifyToken?: (token: string) => any;
};

const clean = (value: unknown, max = 200) =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : '';

const esc = (value: unknown) =>
  String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const STATUSES = ['new', 'awaiting_payment', 'paid', 'ready', 'done', 'cancelled'] as const;

const shopFeePercent = () =>
  parseFeePercent(process.env.SHOP_CARD_FEE_PERCENT ?? process.env.PARENT_CARD_FEE_PERCENT ?? process.env.SHINGI_CARD_FEE_PERCENT);

let schemaReady: Promise<void> | null = null;

export function ensureShopSchema(pool: any) {
  if (!schemaReady) {
    schemaReady = (async () => {
      await pool.query(`CREATE TABLE IF NOT EXISTS shop_products (
        id SERIAL PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT DEFAULT '',
        price_uah INTEGER NOT NULL,
        sizes JSONB DEFAULT '[]'::jsonb,
        image TEXT,
        is_active BOOLEAN DEFAULT TRUE,
        sort_order INTEGER DEFAULT 0,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )`);
      await pool.query(`CREATE TABLE IF NOT EXISTS shop_orders (
        id SERIAL PRIMARY KEY,
        reference TEXT UNIQUE NOT NULL,
        product_id INTEGER,
        product_title TEXT NOT NULL,
        size TEXT,
        qty INTEGER NOT NULL DEFAULT 1,
        price_uah INTEGER NOT NULL,
        total_uah INTEGER NOT NULL,
        fee_uah INTEGER DEFAULT 0,
        customer_name TEXT NOT NULL,
        phone TEXT NOT NULL,
        participant_id INTEGER,
        delivery TEXT NOT NULL DEFAULT 'pickup',
        np_city TEXT,
        np_branch TEXT,
        comment TEXT,
        status TEXT NOT NULL DEFAULT 'new',
        invoice_id TEXT,
        page_url TEXT,
        paid_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )`);
      await pool.query('ALTER TABLE shop_products ADD COLUMN IF NOT EXISTS category TEXT');
      await pool.query('ALTER TABLE shop_orders ADD COLUMN IF NOT EXISTS options TEXT');
      // Тренер, у якого займається учень: імʼя зберігаємо поруч, щоб замовлення не втратило його після змін у команді
      await pool.query('ALTER TABLE shop_orders ADD COLUMN IF NOT EXISTS coach_id INTEGER');
      await pool.query('ALTER TABLE shop_orders ADD COLUMN IF NOT EXISTS coach_name TEXT');
      await pool.query(`CREATE TABLE IF NOT EXISTS shop_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TIMESTAMPTZ DEFAULT NOW())`);
      await pool.query('CREATE INDEX IF NOT EXISTS shop_orders_invoice_idx ON shop_orders (invoice_id)');
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

async function getDogiExtras(pool: any): Promise<DogiExtras> {
  const result = await pool.query(`SELECT key, value FROM shop_settings WHERE key IN ('dogi_patch', 'dogi_name')`);
  const read = (key: string) => {
    const raw = result.rows.find((row: any) => row.key === key)?.value;
    const value = Number(raw);
    return raw === undefined || raw === null || raw === '' || !Number.isFinite(value) || value < 0 ? null : Math.round(value);
  };
  return { patch: read('dogi_patch'), name: read('dogi_name') };
}

const GEAR_KEYS = GEAR_PRICE_ROWS.map((r) => r.key).filter((k) => k !== 'belt');

/** Ціни екіпіровки: з адмінки, а поки їх там немає, із таблиці. off: товари, які зараз не продаємо. */
async function getGear(pool: any): Promise<{ prices: GearPrices; off: string[] }> {
  const result = await pool.query('SELECT key, value FROM shop_settings WHERE key = ANY($1)', [[...GEAR_KEYS.map((k) => `gear_${k}`), 'gear_off']]);
  const read = (key: string) => result.rows.find((row: any) => row.key === key)?.value;
  const prices = { ...GEAR_PRICES };
  for (const k of GEAR_KEYS) {
    const value = Math.round(Number(read(`gear_${k}`)));
    if (Number.isFinite(value) && value > 0) prices[k] = value;
  }
  return { prices, off: String(read('gear_off') ?? '').split(',').filter((id) => (GEAR_IDS as string[]).includes(id)) };
}

/** Тренери, заведені в адмінці. Публічні лише імена: вони й так є на головній. */
async function getCoaches(pool: any): Promise<{ id: number; name: string }[]> {
  try {
    const result = await pool.query('SELECT id, name FROM coaches ORDER BY order_index NULLS LAST, id');
    return result.rows.filter((row: any) => clean(row.name)).map((row: any) => ({ id: row.id, name: clean(row.name, 80) }));
  } catch {
    return [];
  }
}

async function getMonoToken(pool: any) {
  const fromEnv = clean(process.env.MONOBANK_TOKEN) || clean(process.env.MONOBANK_ACQUIRING_TOKEN);
  if (fromEnv) return fromEnv;
  const keys = ['monobank_token', 'MONOBANK_TOKEN', 'monobank_acquiring_token', 'MONOBANK_ACQUIRING_TOKEN'];
  for (const table of ['settings', 'site_content']) {
    try {
      const result = await pool.query(`SELECT key, value FROM ${table} WHERE key = ANY($1)`, [keys]);
      for (const key of keys) {
        const value = clean(result.rows.find((row: any) => row.key === key)?.value, 500);
        if (value) return value;
      }
    } catch {
      /* таблиці може не бути на старих розгортаннях */
    }
  }
  return '';
}

function baseUrl(req: any) {
  const configured = clean(process.env.PUBLIC_SITE_URL) || clean(process.env.SITE_URL) || clean(process.env.APP_URL);
  if (configured) return configured.replace(/\/+$/, '');
  const host = String(req.headers?.['x-forwarded-host'] || req.headers?.host || 'shin-karate.kyiv.ua');
  const proto = String(req.headers?.['x-forwarded-proto'] || 'https');
  return `${proto}://${host}`.replace(/\/+$/, '');
}

const publicProduct = (row: any) => ({
  id: row.id,
  title: row.title,
  description: row.description || '',
  price_uah: Number(row.price_uah),
  sizes: Array.isArray(row.sizes) ? row.sizes : [],
  has_image: Boolean(row.has_image ?? row.image),
  updated_at: row.updated_at,
  is_active: row.is_active,
  sort_order: row.sort_order,
  category: row.category || 'other',
});

const orderView = (row: any) => ({
  id: row.id,
  reference: row.reference,
  product_title: row.product_title,
  size: row.size,
  qty: row.qty,
  total_uah: row.total_uah,
  fee_uah: row.fee_uah,
  customer_name: row.customer_name,
  phone: row.phone,
  delivery: row.delivery,
  np_city: row.np_city,
  np_branch: row.np_branch,
  comment: row.comment,
  options: row.options || null,
  coach_name: row.coach_name || null,
  status: row.status,
  page_url: row.status === 'awaiting_payment' ? row.page_url : null,
  created_at: row.created_at,
  paid_at: row.paid_at,
});

/** Оновлює замовлення за даними Monobank. Викликається з вебхука і з перевірки статусу. */
export async function applyShopInvoiceStatus(
  pool: any,
  params: { invoiceId?: string | null; reference?: string | null; status: string; finalAmountKop?: number | null },
  notify?: (text: string) => Promise<any>
) {
  await ensureShopSchema(pool);
  const found = await pool.query(
    `SELECT * FROM shop_orders
     WHERE ($1::text IS NOT NULL AND invoice_id = $1) OR ($2::text IS NOT NULL AND reference = $2)
     LIMIT 1`,
    [params.invoiceId || null, params.reference || null]
  );
  const order = found.rows[0];
  if (!order) return null;

  if (params.status === 'success' && order.status !== 'paid' && !order.paid_at) {
    const updated = await pool.query(
      `UPDATE shop_orders SET status = 'paid', paid_at = NOW(), updated_at = NOW() WHERE id = $1 AND paid_at IS NULL RETURNING *`,
      [order.id]
    );
    if (updated.rows[0] && notify) {
      const o = updated.rows[0];
      await notify(
        `<b>Оплачено замовлення мерчу №${o.id}</b>\n${esc(o.product_title)}${o.size ? `, розмір ${esc(o.size)}` : ''} × ${o.qty}\n` +
        (o.options ? `${esc(o.options)}\n` : '') +
        (o.coach_name ? `Тренер: ${esc(o.coach_name)}\n` : '') +
        `Сума: ${o.total_uah} грн\n${esc(o.customer_name)}, ${esc(o.phone)}\n` +
        (o.delivery === 'nova_poshta' ? `Нова пошта: ${esc(o.np_city)}, ${esc(o.np_branch)}` : 'Самовивіз у клубі')
      ).catch(() => {});
    }
    return updated.rows[0] || order;
  }
  if (['failure', 'expired', 'reversed'].includes(params.status) && order.status === 'awaiting_payment') {
    const updated = await pool.query(
      `UPDATE shop_orders SET status = 'cancelled', updated_at = NOW() WHERE id = $1 RETURNING *`,
      [order.id]
    );
    return updated.rows[0];
  }
  return order;
}

export function registerShopRoutes({ app, pool, requireAuth, requireAdmin, sendTelegramMessage, verifyToken }: Deps) {
  const orderLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 8,
    message: { error: 'Забагато замовлень з одного пристрою. Спробуйте через 15 хвилин.' },
    standardHeaders: true,
    legacyHeaders: false,
    validate: false,
  });

  const withSchema = (handler: any) => async (req: any, res: any) => {
    try {
      await ensureShopSchema(pool);
      await handler(req, res);
    } catch (error) {
      console.error('Shop route failed:', error);
      if (!res.headersSent) res.status(500).json({ error: 'Помилка магазину. Спробуйте ще раз.' });
    }
  };

  // ── Публічна частина ──────────────────────────────────────────────
  app.get('/api/shop/products', withSchema(async (_req: any, res: any) => {
    const result = await pool.query(
      `SELECT id, title, description, price_uah, sizes, is_active, sort_order, category, updated_at, (image IS NOT NULL) AS has_image
       FROM shop_products WHERE is_active = TRUE ORDER BY sort_order ASC, id ASC`
    );
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json({ products: result.rows.map(publicProduct) });
  }));

  app.get('/api/shop/products/:id/image', withSchema(async (req: any, res: any) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).end();
    const result = await pool.query('SELECT image FROM shop_products WHERE id = $1', [id]);
    const image: string | undefined = result.rows[0]?.image;
    const match = image?.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
    if (!match) return res.status(404).end();
    res.setHeader('Content-Type', match[1]);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(Buffer.from(match[2], 'base64'));
  }));

  // Доґі: ціни виробів у спільній таблиці, шеврон і вишивка з адмінки, відсоток банку тут же
  app.get('/api/shop/dogi', withSchema(async (_req: any, res: any) => {
    const [extras, gear, token, coaches] = await Promise.all([getDogiExtras(pool), getGear(pool), getMonoToken(pool), getCoaches(pool)]);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ extras, gear: gear.prices, gearOff: gear.off, feePercent: shopFeePercent(), card: Boolean(token), coaches });
  }));

  app.post('/api/shop/orders', orderLimiter, withSchema(async (req: any, res: any) => {
    const body = req.body || {};
    const productId = Number(body.productId);
    const qty = Math.min(10, Math.max(1, Math.round(Number(body.qty) || 1)));
    const name = clean(body.name, 80);
    const phone = clean(body.phone, 25);
    const delivery = body.delivery === 'nova_poshta' ? 'nova_poshta' : 'pickup';
    const npCity = clean(body.npCity, 80);
    const npBranch = clean(body.npBranch, 120);
    const comment = clean(body.comment, 500);
    const size = clean(body.size, 20);
    const isDogi = body.kind === 'dogi';

    if (clean(body.website)) return res.json({ success: true }); // пастка для ботів
    if (!isDogi && !Number.isInteger(productId)) return res.status(400).json({ error: 'Оберіть товар' });
    if (name.length < 2 || !/\p{L}.*\p{L}/u.test(name)) return res.status(400).json({ error: 'Вкажіть імʼя' });
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 9 || digits.length > 15) return res.status(400).json({ error: 'Вкажіть номер телефону' });
    if (delivery === 'nova_poshta' && (!npCity || !npBranch)) {
      return res.status(400).json({ error: 'Вкажіть місто і відділення Нової пошти' });
    }

    let product: { id: number | null; title: string; price_uah: number };
    let options: string | null = null;
    let payOnline = true;
    let baseTotal = 0;
    const gear = isDogi ? cleanGear(body.gear) : [];
    if (isDogi && Array.isArray(body.gear) && body.gear.length !== gear.length) return res.status(400).json({ error: 'Оберіть розмір і колір екіпіровки' });
    const stock = gear.length ? await getGear(pool) : { prices: GEAR_PRICES, off: [] as string[] };
    if (gear.some((g) => stock.off.includes(g.id))) return res.status(400).json({ error: 'Один із товарів уже не продається. Онови сторінку й перевір замовлення.' });
    // товари, заведені в адмінці: футболки, форма
    let goods: { label: string; sum: number }[] = [];
    if (isDogi && Array.isArray(body.goods) && body.goods.length) {
      const ids = body.goods.slice(0, 30).map((x: any) => Number(x?.id)).filter(Number.isInteger);
      const rows = (await pool.query('SELECT id, title, price_uah, sizes FROM shop_products WHERE is_active = TRUE AND id = ANY($1::int[])', [ids])).rows;
      const lines = goodsItems(body.goods.slice(0, 30), rows.map((r: any) => ({ id: r.id, title: r.title, price_uah: Number(r.price_uah), sizes: Array.isArray(r.sizes) ? r.sizes : [] })));
      if (!lines) return res.status(400).json({ error: 'Один із товарів уже не продається або немає розміру. Онови сторінку й перевір замовлення.' });
      goods = lines;
    }
    if (isDogi && (gear.length || goods.length) && !size) {
      // лише екіпіровка, без доґі
      const quoteGear = merchQuote(null, gear, { patch: null, name: null }, stock.prices, goods);
      baseTotal = quoteGear.base;
      product = { id: null, title: goods.length ? 'Мерч клубу' : 'Екіпіровка для карате', price_uah: baseTotal };
      options = quoteGear.items.map((i) => `${i.label}, ${i.sum} грн`).join('; ');
      payOnline = body.pay !== 'club';
    } else if (isDogi) {
      const line = String(body.line || '') as DogiLine;
      if (!Object.prototype.hasOwnProperty.call(DOGI_LINES, line)) return res.status(400).json({ error: 'Оберіть модель доґі' });
      const choice: DogiChoice = { line, size, qty, belt: clean(body.belt, 12) || null, patch: body.patch === true, name: cleanDogiName(body.nameText) };
      const extras = await getDogiExtras(pool);
      const quoteDogi = dogiQuote(choice, extras);
      if (!quoteDogi.ok) return res.status(400).json({ error: 'Оберіть розмір' });
      product = { id: null, title: quoteDogi.title, price_uah: quoteDogi.unit };
      const quoteAll = merchQuote(choice, gear, extras, stock.prices, goods);
      baseTotal = quoteAll.base;
      options = [...quoteDogi.items.slice(1), ...quoteAll.gearItems].map((i) => (i.sum === null ? `${i.label} (ціну називає тренер)` : `${i.label}, ${i.sum} грн`)).join('; ') || null;
      payOnline = body.pay !== 'club';
    } else {
      const productResult = await pool.query('SELECT * FROM shop_products WHERE id = $1 AND is_active = TRUE', [productId]);
      const row = productResult.rows[0];
      if (!row) return res.status(404).json({ error: 'Товар більше не продається' });
      const sizes: string[] = Array.isArray(row.sizes) ? row.sizes : [];
      if (sizes.length && !sizes.includes(size)) return res.status(400).json({ error: 'Оберіть розмір' });
      product = { id: row.id, title: row.title, price_uah: Number(row.price_uah) };
      baseTotal = product.price_uah * qty;
    }

    const coachId = Number(body.coachId) || 0;
    const coach = coachId > 0 ? (await getCoaches(pool)).find((c) => c.id === coachId) || null : null;
    if (coachId > 0 && !coach) return res.status(400).json({ error: 'Такого тренера вже немає у списку. Оберіть ще раз.' });

    let participantId: number | null = null;
    const auth = String(req.headers?.authorization || '');
    if (auth.startsWith('Bearer ') && verifyToken) {
      try {
        const payload = verifyToken(auth.slice(7));
        if (payload?.role === 'parent' && /^\d+$/.test(String(payload.sub))) participantId = Number(payload.sub);
      } catch {
        /* гість */
      }
    }

    const orderQty = isDogi && !size ? 1 : qty;
    const reference = `shop_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
    const monoToken = payOnline ? await getMonoToken(pool) : '';
    const quote = monoToken ? grossUp(baseTotal, shopFeePercent()) : { total_uah: baseTotal, fee_uah: 0 };

    const inserted = await pool.query(
      `INSERT INTO shop_orders (reference, product_id, product_title, size, qty, price_uah, total_uah, fee_uah,
         customer_name, phone, participant_id, delivery, np_city, np_branch, comment, status, options, coach_id, coach_name)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING *`,
      [reference, product.id, product.title, size || null, orderQty, product.price_uah, quote.total_uah, quote.fee_uah,
        name, phone, participantId, delivery, npCity || null, npBranch || null, comment || null,
        monoToken ? 'awaiting_payment' : 'new', options, coach?.id ?? null, coach?.name ?? null]
    );
    let order = inserted.rows[0];

    const summary =
      `<b>Нове замовлення мерчу №${order.id}</b>\n${esc(order.product_title)}${order.size ? `, розмір ${esc(order.size)}` : ''} × ${order.qty}\n` +
      (options ? `${esc(options)}\n` : '') +
      (coach ? `Тренер: ${esc(coach.name)}\n` : isDogi ? 'Тренер: не вказано\n' : '') +
      `Сума: ${order.total_uah} грн${monoToken ? ' (очікує оплату карткою)' : ' (оплата при отриманні)'}\n` +
      `${esc(name)}, ${esc(phone)}\n` +
      (delivery === 'nova_poshta' ? `Нова пошта: ${esc(npCity)}, ${esc(npBranch)}` : 'Самовивіз у клубі') +
      (comment ? `\nКоментар: ${esc(comment)}` : '');

    await sendPushToRole(pool, 'admin', {
      title: `Замовлення мерчу №${order.id}`,
      body: `${order.product_title}${order.size ? `, ${order.size}` : ''} × ${order.qty}, ${order.total_uah} грн`,
      url: '/admin',
      tag: `shop${order.id}`,
    }).catch(() => {});

    if (!monoToken) {
      await sendTelegramMessage(summary).catch(() => {});
      return res.json({ success: true, reference, status: order.status });
    }

    const purpose = `Мерч BLACK BEAR DOJO: ${product.title}${size ? ` (${size})` : ''} × ${orderQty}${size && gear.length + goods.length ? ' та інше' : ''}`;
    const monoResponse = await fetch('https://api.monobank.ua/api/merchant/invoice/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Token': monoToken, 'X-Cms': 'Black Bear Dojo', 'X-Cms-Version': '1.0.0' },
      body: JSON.stringify({
        amount: quote.total_uah * 100,
        ccy: 980,
        merchantPaymInfo: { reference, destination: purpose, comment: purpose },
        redirectUrl: payReturnUrl(baseUrl(req), `/shop/order/${encodeURIComponent(reference)}`, req.body?.app),
        webHookUrl: `${baseUrl(req)}/api/monobank/webhook`,
        validity: 3600,
        paymentType: 'debit',
      }),
    });
    const monoData: any = await monoResponse.json().catch(() => ({}));
    if (!monoResponse.ok || !monoData?.invoiceId || !monoData?.pageUrl) {
      console.error('Shop invoice create failed', monoResponse.status, monoData);
      await pool.query(`UPDATE shop_orders SET status = 'new', updated_at = NOW() WHERE id = $1`, [order.id]);
      await sendTelegramMessage(summary.replace('(очікує оплату карткою)', '(Monobank не створив рахунок — звʼязатися з покупцем)')).catch(() => {});
      return res.json({ success: true, reference, status: 'new' });
    }
    const updated = await pool.query(
      `UPDATE shop_orders SET invoice_id = $1, page_url = $2, updated_at = NOW() WHERE id = $3 RETURNING *`,
      [monoData.invoiceId, monoData.pageUrl, order.id]
    );
    order = updated.rows[0];
    res.json({ success: true, reference, status: order.status, pageUrl: order.page_url });
  }));

  app.get('/api/shop/orders/:reference', withSchema(async (req: any, res: any) => {
    const reference = clean(req.params.reference, 80);
    if (!/^shop_\d+_[a-f0-9]{12}$/.test(reference)) return res.status(404).json({ error: 'Замовлення не знайдено' });
    let result = await pool.query('SELECT * FROM shop_orders WHERE reference = $1', [reference]);
    let order = result.rows[0];
    if (!order) return res.status(404).json({ error: 'Замовлення не знайдено' });

    // Якщо вебхук ще не дійшов — питаємо Monobank напряму.
    if (order.status === 'awaiting_payment' && order.invoice_id) {
      const monoToken = await getMonoToken(pool);
      if (monoToken) {
        try {
          const statusRes = await fetch(
            `https://api.monobank.ua/api/merchant/invoice/status?invoiceId=${encodeURIComponent(order.invoice_id)}`,
            { headers: { 'X-Token': monoToken } }
          );
          const statusData: any = await statusRes.json().catch(() => ({}));
          if (statusRes.ok && typeof statusData?.status === 'string') {
            order = (await applyShopInvoiceStatus(pool, { invoiceId: order.invoice_id, status: statusData.status }, sendTelegramMessage)) || order;
          }
        } catch {
          /* лишаємо поточний статус */
        }
      }
    }
    res.setHeader('Cache-Control', 'no-store');
    // Публічне посилання на замовлення: без імені, телефону й адреси покупця.
    const { customer_name: _n, phone: _p, np_city: _c, np_branch: _b, comment: _m, options, coach_name: _t, ...publicOrder } = orderView(order);
    // склад замовлення показуємо, прізвище з напису на куртці ні
    res.json({ order: { ...publicOrder, options: options ? String(options).replace(/Напис на куртці: [^,(;]*[^,(; ]/g, 'Напис на куртці') : null } });
  }));

  // ── Адмінка ──────────────────────────────────────────────────────
  const productInput = (body: any) => {
    const title = clean(body.title, 120);
    const price = Math.round(Number(body.price_uah));
    const sizes = Array.isArray(body.sizes)
      ? body.sizes.map((s: unknown) => clean(s, 20)).filter(Boolean).slice(0, 20)
      : String(body.sizes || '').split(',').map((s) => s.trim().slice(0, 20)).filter(Boolean).slice(0, 20);
    const image = typeof body.image === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(body.image) && body.image.length < 3_000_000
      ? body.image
      : undefined;
    return {
      title,
      category: SHOP_CATEGORIES.find((c) => c.id === body.category)?.id ?? 'other',
      description: clean(body.description, 1000),
      price,
      sizes,
      image,
      removeImage: body.image === null,
      isActive: body.is_active !== false,
      sortOrder: Number.isFinite(Number(body.sort_order)) ? Math.round(Number(body.sort_order)) : 0,
    };
  };

  app.get('/api/admin/shop/products', requireAdmin, withSchema(async (_req: any, res: any) => {
    const result = await pool.query(
      `SELECT id, title, description, price_uah, sizes, is_active, sort_order, category, updated_at, (image IS NOT NULL) AS has_image
       FROM shop_products ORDER BY sort_order ASC, id ASC`
    );
    res.json({ products: result.rows.map(publicProduct) });
  }));

  app.post('/api/admin/shop/products', requireAdmin, withSchema(async (req: any, res: any) => {
    const p = productInput(req.body || {});
    if (!p.title || !Number.isFinite(p.price) || p.price <= 0) return res.status(400).json({ error: 'Вкажіть назву і ціну' });
    const result = await pool.query(
      `INSERT INTO shop_products (title, description, price_uah, sizes, image, is_active, sort_order, category)
       VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8) RETURNING id`,
      [p.title, p.description, p.price, JSON.stringify(p.sizes), p.image || null, p.isActive, p.sortOrder, p.category]
    );
    res.json({ success: true, id: result.rows[0].id });
  }));

  app.put('/api/admin/shop/products/:id', requireAdmin, withSchema(async (req: any, res: any) => {
    const id = Number(req.params.id);
    const p = productInput(req.body || {});
    if (!Number.isInteger(id) || !p.title || !Number.isFinite(p.price) || p.price <= 0) {
      return res.status(400).json({ error: 'Вкажіть назву і ціну' });
    }
    await pool.query(
      `UPDATE shop_products SET title = $1, description = $2, price_uah = $3, sizes = $4::jsonb, is_active = $5, sort_order = $6,
         image = CASE WHEN $7::boolean THEN NULL WHEN $8::text IS NOT NULL THEN $8 ELSE image END,
         category = $10, updated_at = NOW()
       WHERE id = $9`,
      [p.title, p.description, p.price, JSON.stringify(p.sizes), p.isActive, p.sortOrder, p.removeImage, p.image || null, id, p.category]
    );
    res.json({ success: true });
  }));

  app.delete('/api/admin/shop/products/:id', requireAdmin, withSchema(async (req: any, res: any) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Невірний товар' });
    // Замовлення зберігають назву і ціну, тому товар можна прибрати без втрати історії.
    await pool.query('DELETE FROM shop_products WHERE id = $1', [id]);
    res.json({ success: true });
  }));

  app.put('/api/admin/shop/dogi', requireAdmin, withSchema(async (req: any, res: any) => {
    for (const [key, field] of [['dogi_patch', 'patch'], ['dogi_name', 'name']] as const) {
      const raw = req.body?.[field];
      const value = raw === null || raw === '' || raw === undefined ? null : Math.round(Number(raw));
      if (value !== null && (!Number.isFinite(value) || value < 0 || value > 10000)) return res.status(400).json({ error: 'Вкажіть ціну числом' });
      await pool.query(
        `INSERT INTO shop_settings (key, value, updated_at) VALUES ($1, $2, NOW()) ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = NOW()`,
        [key, value === null ? null : String(value)]
      );
    }
    for (const id of GEAR_KEYS) {
      const raw = req.body?.gear?.[id];
      if (raw === undefined) continue;
      const value = raw === null || raw === '' ? null : Math.round(Number(raw));
      if (value !== null && (!Number.isFinite(value) || value <= 0 || value > 10000)) return res.status(400).json({ error: 'Вкажіть ціну числом' });
      await pool.query(
        `INSERT INTO shop_settings (key, value, updated_at) VALUES ($1, $2, NOW()) ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = NOW()`,
        [`gear_${id}`, value === null ? null : String(value)]
      );
    }
    if (Array.isArray(req.body?.off)) {
      const off = req.body.off.filter((id: any) => (GEAR_IDS as string[]).includes(id)).join(',');
      await pool.query(`INSERT INTO shop_settings (key, value, updated_at) VALUES ('gear_off', $1, NOW()) ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = NOW()`, [off]);
    }
    const now = await getGear(pool);
    res.json({ success: true, extras: await getDogiExtras(pool), gear: now.prices, gearOff: now.off });
  }));

  app.get('/api/admin/shop/orders', requireAdmin, withSchema(async (_req: any, res: any) => {
    const result = await pool.query('SELECT * FROM shop_orders ORDER BY created_at DESC LIMIT 300');
    res.json({ orders: result.rows.map(orderView) });
  }));

  app.patch('/api/admin/shop/orders/:id', requireAdmin, withSchema(async (req: any, res: any) => {
    const id = Number(req.params.id);
    const status = String(req.body?.status || '');
    if (!Number.isInteger(id) || !(STATUSES as readonly string[]).includes(status)) {
      return res.status(400).json({ error: 'Невірний статус' });
    }
    await pool.query(
      `UPDATE shop_orders SET status = $1, updated_at = NOW(),
         paid_at = CASE WHEN $1 = 'paid' THEN COALESCE(paid_at, NOW()) ELSE paid_at END
       WHERE id = $2`,
      [status, id]
    );
    res.json({ success: true });
  }));

  void requireAuth;
}
