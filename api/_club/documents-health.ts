import type express from 'express';
import { DEFAULT_DOCUMENTS, type ClubDocumentKey } from './document-texts.js';

// Договір і згоди онлайн + медогляд і страховка учнів.

type Deps = {
  app: express.Express;
  pool: any;
  requireStaff: express.RequestHandler;
  requireAdmin: express.RequestHandler;
  getParentParticipantId: (req: express.Request) => Promise<number | null>;
  getParentFamilyParticipantIds: (participantId: number) => Promise<number[]>;
  notifyParent: (participantId: number, type: string, message: string, buttons?: any, skipTelegram?: boolean) => Promise<any>;
  logAuditAction: (userId: number, role: string, action: string, type: string, entityId?: number, details?: any) => Promise<void> | void;
};

export const LEGAL_DETAILS_KEY = 'club_legal_details';
const SITE = 'https://shin-karate.kyiv.ua';
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const REMIND_DAYS = 14;

type LegalDetails = { executor: string; executor_code: string; executor_address: string; executor_iban: string; phone: string; email: string; hall_address: string };
const DEFAULT_LEGAL: LegalDetails = {
  executor: '',
  executor_code: '',
  executor_address: '',
  executor_iban: '',
  phone: '095 475 65 00',
  email: '',
  hall_address: "м. Київ, вул. Сім'ї Бродських, 31/33",
};

let schemaReady: Promise<void> | null = null;
const ensureSchema = (pool: any) => {
  if (!schemaReady) {
    schemaReady = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS club_documents (
          key TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          body TEXT NOT NULL,
          required BOOLEAN NOT NULL DEFAULT TRUE,
          version INTEGER NOT NULL DEFAULT 1,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS club_document_acceptances (
          id SERIAL PRIMARY KEY,
          participant_id INTEGER REFERENCES participants(id) ON DELETE CASCADE,
          document_key TEXT NOT NULL,
          version INTEGER NOT NULL,
          accepted BOOLEAN NOT NULL DEFAULT TRUE,
          accepted_by TEXT,
          login TEXT,
          ip TEXT,
          user_agent TEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_club_doc_acc_participant ON club_document_acceptances(participant_id, document_key);
        CREATE TABLE IF NOT EXISTS participant_health_records (
          id SERIAL PRIMARY KEY,
          participant_id INTEGER REFERENCES participants(id) ON DELETE CASCADE,
          kind TEXT NOT NULL DEFAULT 'medical',
          valid_until DATE NOT NULL,
          note TEXT,
          file_mime TEXT,
          file_data BYTEA,
          status TEXT NOT NULL DEFAULT 'pending',
          submitted_by TEXT,
          reviewed_by INTEGER,
          reviewed_at TIMESTAMP,
          reminded_at DATE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_health_participant ON participant_health_records(participant_id, kind);
      `);
      for (const doc of DEFAULT_DOCUMENTS) {
        await pool.query(
          `INSERT INTO club_documents (key, title, body, required, version) VALUES ($1, $2, $3, $4, 1)
           ON CONFLICT (key) DO NOTHING`,
          [doc.key, doc.title, doc.body, doc.required]
        );
      }
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
};

const readLegal = async (pool: any): Promise<LegalDetails> => {
  const r = await pool.query('SELECT value FROM settings WHERE key = $1', [LEGAL_DETAILS_KEY]);
  try {
    return { ...DEFAULT_LEGAL, ...(r.rows[0]?.value ? JSON.parse(r.rows[0].value) : {}) };
  } catch {
    return { ...DEFAULT_LEGAL };
  }
};

const render = (body: string, legal: LegalDetails) => {
  const fill = (v: string, fallback: string) => (v && v.trim() ? v.trim() : fallback);
  const map: Record<string, string> = {
    executor: fill(legal.executor, 'Black Bear Dojo'),
    executor_code: fill(legal.executor_code, '—'),
    executor_address: fill(legal.executor_address, '—'),
    executor_iban: fill(legal.executor_iban, '—'),
    phone: fill(legal.phone, '—'),
    email: fill(legal.email, '—'),
    hall_address: fill(legal.hall_address, DEFAULT_LEGAL.hall_address),
    site: SITE,
  };
  return body.replace(/\{\{(\w+)\}\}/g, (_m, k) => map[k] ?? '');
};

const listDocuments = async (pool: any) => {
  await ensureSchema(pool);
  const legal = await readLegal(pool);
  const r = await pool.query('SELECT key, title, body, required, version, updated_at FROM club_documents ORDER BY required DESC, key ASC');
  const order: ClubDocumentKey[] = ['offer', 'data_consent', 'health_consent', 'media_consent'];
  return r.rows
    .map((d: any) => ({ ...d, text: render(d.body, legal) }))
    .sort((a: any, b: any) => order.indexOf(a.key) - order.indexOf(b.key));
};

const isDate = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(v).getTime());

const coachScope = (req: express.Request) => {
  const user = (req as any).user;
  return user?.role === 'coach' && user?.coach_id ? Number(user.coach_id) : null;
};

// Реєстрація: обов'язкові згоди перевіряються на сервері, а прийняття записується в тій самій заявці.
export async function missingRequiredConsents(pool: any, consents: any): Promise<string[]> {
  const docs = await listDocuments(pool);
  return docs.filter((d: any) => d.required && consents?.[d.key] !== true).map((d: any) => d.title);
}

export async function recordRegistrationConsents(pool: any, req: express.Request, participantIds: number[], consents: any, signedName: string) {
  const docs = await listDocuments(pool);
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim().slice(0, 64);
  const ua = String(req.headers['user-agent'] || '').slice(0, 300);
  for (const pid of participantIds) {
    for (const d of docs) {
      if (typeof consents?.[d.key] !== 'boolean' && !d.required) continue;
      await pool.query(
        `INSERT INTO club_document_acceptances (participant_id, document_key, version, accepted, accepted_by, login, ip, user_agent)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [pid, d.key, d.version, consents?.[d.key] === true, String(signedName || '').slice(0, 120) || null, 'registration', ip, ua]
      );
    }
  }
}

export async function runHealthReminders(pool: any, notifyParent: Deps['notifyParent']) {
  await ensureSchema(pool);
  // Найновіший дійсний (не відхилений) медогляд кожного учня, термін якого спливає за 14 днів або вже сплив,
  // і нагадування за нього ще не надсилали.
  const r = await pool.query(
    `SELECT DISTINCT ON (h.participant_id, h.kind) h.id, h.participant_id, h.kind, h.valid_until, h.reminded_at, p.name
       FROM participant_health_records h
       JOIN participants p ON p.id = h.participant_id
      WHERE h.status <> 'rejected' AND COALESCE(p.status, 'active') = 'active'
      ORDER BY h.participant_id, h.kind, h.valid_until DESC`
  );
  let sent = 0;
  const today = new Date();
  for (const row of r.rows) {
    const until = new Date(row.valid_until);
    const days = Math.ceil((until.getTime() - today.getTime()) / 86400000);
    if (days > REMIND_DAYS || row.reminded_at) continue;
    const what = row.kind === 'insurance' ? 'Страховка' : 'Медогляд';
    const dateLabel = until.toLocaleDateString('uk-UA');
    const message = days < 0
      ? `${what} ${row.name} закінчився ${dateLabel}. Завантажте нову довідку в додатку, щоб не пропускати тренування.`
      : `${what} ${row.name} діє до ${dateLabel}. Оновіть довідку і завантажте її в додатку.`;
    try {
      await notifyParent(Number(row.participant_id), 'health', message);
      await pool.query('UPDATE participant_health_records SET reminded_at = CURRENT_DATE WHERE id = $1', [row.id]);
      sent += 1;
    } catch (e) {
      console.warn('health reminder failed', e);
    }
  }
  return { healthReminders: sent };
}

export function registerDocumentsAndHealth(deps: Deps) {
  const { app, pool, requireStaff, requireAdmin, getParentParticipantId, getParentFamilyParticipantIds, notifyParent, logAuditAction } = deps;

  // ---------- Документи: публічно ----------
  app.get('/api/documents', async (_req, res) => {
    try {
      const docs = await listDocuments(pool);
      res.json({ documents: docs.map(({ body, ...d }: any) => d) });
    } catch (e) {
      console.error('documents list failed', e);
      res.status(500).json({ error: 'Не вдалося завантажити документи' });
    }
  });

  // ---------- Документи: батьки ----------
  const familyIds = async (req: express.Request) => {
    const pid = await getParentParticipantId(req);
    if (!pid) return null;
    const ids = await getParentFamilyParticipantIds(pid);
    return ids.length ? ids : [pid];
  };

  app.get('/api/parent/documents', async (req, res) => {
    try {
      const ids = await familyIds(req);
      if (!ids) return res.status(401).json({ error: 'Not logged in as parent' });
      const docs = await listDocuments(pool);
      const acc = await pool.query(
        `SELECT DISTINCT ON (participant_id, document_key) participant_id, document_key, version, accepted, created_at
           FROM club_document_acceptances WHERE participant_id = ANY($1::int[])
          ORDER BY participant_id, document_key, created_at DESC`,
        [ids]
      );
      const children = await pool.query('SELECT id, name FROM participants WHERE id = ANY($1::int[]) ORDER BY name', [ids]);
      const status = children.rows.map((c: any) => {
        const mine = acc.rows.filter((a: any) => Number(a.participant_id) === Number(c.id));
        const docsState = docs.map((d: any) => {
          const last = mine.find((a: any) => a.document_key === d.key);
          const current = Boolean(last && Number(last.version) === Number(d.version));
          return { key: d.key, answered: current, accepted: current ? Boolean(last.accepted) : null, accepted_at: current ? last.created_at : null };
        });
        const missingRequired = docs.filter((d: any) => d.required && !docsState.find((s: any) => s.key === d.key && s.answered && s.accepted)).map((d: any) => d.key);
        return { id: c.id, name: c.name, documents: docsState, missingRequired };
      });
      res.json({ documents: docs.map(({ body, ...d }: any) => d), children: status });
    } catch (e) {
      console.error('parent documents failed', e);
      res.status(500).json({ error: 'Не вдалося завантажити документи' });
    }
  });

  // answers: { offer: true, data_consent: true, health_consent: true, media_consent: false }
  app.post('/api/parent/documents/accept', async (req, res) => {
    try {
      const ids = await familyIds(req);
      if (!ids) return res.status(401).json({ error: 'Not logged in as parent' });
      const answers = req.body?.answers || {};
      const docs = await listDocuments(pool);
      for (const d of docs) {
        if (d.required && answers[d.key] !== true) {
          return res.status(400).json({ error: `Потрібно погодитись: ${d.title}` });
        }
      }
      const targetIds = Array.isArray(req.body?.participant_ids) && req.body.participant_ids.length
        ? ids.filter((id) => req.body.participant_ids.map(Number).includes(Number(id)))
        : ids;
      const who = String(req.body?.signed_name || '').trim().slice(0, 120) || null;
      const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim().slice(0, 64);
      const ua = String(req.headers['user-agent'] || '').slice(0, 300);
      const user = (req as any).user || {};
      for (const pid of targetIds) {
        for (const d of docs) {
          if (typeof answers[d.key] !== 'boolean') continue;
          await pool.query(
            `INSERT INTO club_document_acceptances (participant_id, document_key, version, accepted, accepted_by, login, ip, user_agent)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [pid, d.key, d.version, answers[d.key], who, user.login || null, ip, ua]
          );
        }
      }
      res.json({ success: true });
    } catch (e) {
      console.error('accept documents failed', e);
      res.status(500).json({ error: 'Не вдалося зберегти згоду' });
    }
  });

  // ---------- Документи: адмін ----------
  app.get('/api/admin/documents', requireStaff, async (_req, res) => {
    try {
      const docs = await listDocuments(pool);
      res.json({ documents: docs, legal: await readLegal(pool) });
    } catch (e) {
      res.status(500).json({ error: 'Не вдалося завантажити документи' });
    }
  });

  app.put('/api/admin/documents/:key', requireAdmin, async (req, res) => {
    const key = String(req.params.key);
    const title = String(req.body?.title || '').trim();
    const body = String(req.body?.body || '').trim();
    if (!title || body.length < 50) return res.status(400).json({ error: 'Порожній документ' });
    try {
      await ensureSchema(pool);
      const r = await pool.query(
        `UPDATE club_documents SET title = $2, body = $3, version = version + 1, updated_at = CURRENT_TIMESTAMP
          WHERE key = $1 AND (title <> $2 OR body <> $3) RETURNING version`,
        [key, title, body]
      );
      const user = (req as any).user;
      if (r.rows[0]) logAuditAction(user?.id || null, user?.role || 'admin', `Нова редакція документа ${key} (v${r.rows[0].version})`, 'settings');
      res.json({ success: true, version: r.rows[0]?.version || null });
    } catch (e) {
      res.status(500).json({ error: 'Не вдалося зберегти документ' });
    }
  });

  app.put('/api/admin/legal-details', requireAdmin, async (req, res) => {
    const input = req.body || {};
    const clean: any = {};
    for (const k of Object.keys(DEFAULT_LEGAL)) clean[k] = String(input[k] ?? '').trim().slice(0, 300);
    try {
      await ensureSchema(pool);
      const before = await readLegal(pool);
      await pool.query('INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2', [LEGAL_DETAILS_KEY, JSON.stringify(clean)]);
      // Змінились реквізити — це нова редакція документів, де вони підставляються; батьки підписують знову.
      const changed = Object.keys(DEFAULT_LEGAL).filter((k) => String((before as any)[k] || '') !== String(clean[k] || ''));
      if (changed.length) {
        const docs = await pool.query('SELECT key, body FROM club_documents');
        for (const d of docs.rows) {
          if (changed.some((k) => String(d.body).includes(`{{${k}}}`))) {
            await pool.query('UPDATE club_documents SET version = version + 1, updated_at = CURRENT_TIMESTAMP WHERE key = $1', [d.key]);
          }
        }
      }
      res.json({ success: true, legal: clean });
    } catch (e) {
      res.status(500).json({ error: 'Не вдалося зберегти реквізити' });
    }
  });

  // ---------- Медогляд і страховка ----------
  const decodeFile = (dataUrl: any) => {
    if (!dataUrl) return null;
    const m = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl));
    if (!m) throw new Error('Файл має бути фото (JPG, PNG) або PDF');
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > MAX_FILE_BYTES) throw new Error('Файл більший за 4 МБ');
    return { mime: m[1], buf };
  };

  app.get('/api/parent/health', async (req, res) => {
    try {
      const ids = await familyIds(req);
      if (!ids) return res.status(401).json({ error: 'Not logged in as parent' });
      await ensureSchema(pool);
      const r = await pool.query(
        `SELECT id, participant_id, kind, valid_until, note, status, (file_data IS NOT NULL) AS has_file, created_at
           FROM participant_health_records WHERE participant_id = ANY($1::int[]) AND status <> 'rejected'
          ORDER BY valid_until DESC`,
        [ids]
      );
      res.json({ records: r.rows });
    } catch (e) {
      res.status(500).json({ error: 'Не вдалося завантажити довідки' });
    }
  });

  app.post('/api/parent/health', async (req, res) => {
    try {
      const ids = await familyIds(req);
      if (!ids) return res.status(401).json({ error: 'Not logged in as parent' });
      const participantId = Number(req.body?.participant_id);
      if (!ids.includes(participantId)) return res.status(403).json({ error: 'Це не ваша дитина' });
      const kind = req.body?.kind === 'insurance' ? 'insurance' : 'medical';
      if (!isDate(req.body?.valid_until)) return res.status(400).json({ error: 'Вкажіть, до якої дати діє довідка' });
      let file = null;
      try { file = decodeFile(req.body?.file); } catch (e: any) { return res.status(400).json({ error: e.message }); }
      await ensureSchema(pool);
      const r = await pool.query(
        `INSERT INTO participant_health_records (participant_id, kind, valid_until, note, file_mime, file_data, status, submitted_by)
         VALUES ($1, $2, $3, $4, $5, $6, 'pending', 'parent') RETURNING id`,
        [participantId, kind, req.body.valid_until, String(req.body?.note || '').slice(0, 500) || null, file?.mime || null, file?.buf || null]
      );
      res.json({ success: true, id: r.rows[0].id });
    } catch (e) {
      console.error('health submit failed', e);
      res.status(500).json({ error: 'Не вдалося зберегти довідку' });
    }
  });

  // Файл довідки: працівник клубу або батьки цієї дитини.
  app.get('/api/health-records/:id/file', async (req, res) => {
    try {
      await ensureSchema(pool);
      const r = await pool.query('SELECT participant_id, file_mime, file_data FROM participant_health_records WHERE id = $1', [Number(req.params.id)]);
      const row = r.rows[0];
      if (!row?.file_data) return res.sendStatus(404);
      let allowed = false;
      const ids = await familyIds(req).catch(() => null);
      if (ids && ids.includes(Number(row.participant_id))) allowed = true;
      if (!allowed) {
        await new Promise<void>((resolve) => requireStaff(req, { status: () => ({ json: () => resolve() }), sendStatus: () => resolve() } as any, () => { allowed = true; resolve(); }));
      }
      if (!allowed) return res.sendStatus(403);
      res.setHeader('Content-Type', row.file_mime || 'application/octet-stream');
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(row.file_data);
    } catch (e) {
      res.sendStatus(500);
    }
  });

  // Зведення для тренера/адміна: по кожному учню — останній медогляд і страховка, документи.
  app.get('/api/admin/health', requireStaff, async (req, res) => {
    try {
      await ensureSchema(pool);
      const coachId = coachScope(req);
      const docs = await listDocuments(pool);
      const people = await pool.query(
        `SELECT p.id, p.name, g.name AS group_name
           FROM participants p LEFT JOIN groups g ON g.id = p.group_id
          WHERE COALESCE(p.status, 'active') = 'active' AND ($1::int IS NULL OR g.coach_id = $1)
          ORDER BY g.name NULLS LAST, p.name`,
        [coachId]
      );
      const ids = people.rows.map((p: any) => p.id);
      const health = await pool.query(
        `SELECT DISTINCT ON (participant_id, kind) id, participant_id, kind, valid_until, status, note, (file_data IS NOT NULL) AS has_file, created_at
           FROM participant_health_records WHERE participant_id = ANY($1::int[]) AND status <> 'rejected'
          ORDER BY participant_id, kind, valid_until DESC, created_at DESC`,
        [ids]
      );
      const acc = await pool.query(
        `SELECT DISTINCT ON (participant_id, document_key) participant_id, document_key, version, accepted, created_at
           FROM club_document_acceptances WHERE participant_id = ANY($1::int[])
          ORDER BY participant_id, document_key, created_at DESC`,
        [ids]
      );
      const rows = people.rows.map((p: any) => {
        const h = health.rows.filter((x: any) => Number(x.participant_id) === Number(p.id));
        const a = acc.rows.filter((x: any) => Number(x.participant_id) === Number(p.id));
        return {
          ...p,
          medical: h.find((x: any) => x.kind === 'medical') || null,
          insurance: h.find((x: any) => x.kind === 'insurance') || null,
          documents: docs.map((d: any) => {
            const last = a.find((x: any) => x.document_key === d.key);
            const current = Boolean(last && Number(last.version) === Number(d.version));
            return { key: d.key, title: d.title, required: d.required, accepted: current ? Boolean(last.accepted) : null, accepted_at: current ? last.created_at : null };
          }),
        };
      });
      res.json({ participants: rows });
    } catch (e) {
      console.error('admin health failed', e);
      res.status(500).json({ error: 'Не вдалося завантажити медогляди' });
    }
  });

  // Тренер вносить медогляд сам (паперова довідка) — одразу підтверджений.
  app.post('/api/admin/health', requireStaff, async (req, res) => {
    try {
      const participantId = Number(req.body?.participant_id);
      const kind = req.body?.kind === 'insurance' ? 'insurance' : 'medical';
      if (!participantId || !isDate(req.body?.valid_until)) return res.status(400).json({ error: 'Вкажіть учня і дату' });
      await ensureSchema(pool);
      const coachId = coachScope(req);
      if (coachId !== null) {
        const ok = await pool.query('SELECT 1 FROM participants p JOIN groups g ON g.id = p.group_id WHERE p.id = $1 AND g.coach_id = $2', [participantId, coachId]);
        if (!ok.rows.length) return res.status(403).json({ error: 'Учень не з вашої групи' });
      }
      const user = (req as any).user;
      const r = await pool.query(
        `INSERT INTO participant_health_records (participant_id, kind, valid_until, note, status, submitted_by, reviewed_by, reviewed_at)
         VALUES ($1, $2, $3, $4, 'confirmed', 'staff', $5, CURRENT_TIMESTAMP) RETURNING id`,
        [participantId, kind, req.body.valid_until, String(req.body?.note || '').slice(0, 500) || null, user?.id || null]
      );
      res.json({ success: true, id: r.rows[0].id });
    } catch (e) {
      res.status(500).json({ error: 'Не вдалося зберегти' });
    }
  });

  app.patch('/api/admin/health/:id', requireStaff, async (req, res) => {
    const status = req.body?.status === 'rejected' ? 'rejected' : 'confirmed';
    try {
      await ensureSchema(pool);
      const coachId = coachScope(req);
      const user = (req as any).user;
      const r = await pool.query(
        `UPDATE participant_health_records h SET status = $2, reviewed_by = $3, reviewed_at = CURRENT_TIMESTAMP
           FROM participants p LEFT JOIN groups g ON g.id = p.group_id
          WHERE h.id = $1 AND p.id = h.participant_id AND ($4::int IS NULL OR g.coach_id = $4)
          RETURNING h.participant_id, h.kind, h.valid_until, p.name`,
        [Number(req.params.id), status, user?.id || null, coachId]
      );
      const row = r.rows[0];
      if (!row) return res.status(404).json({ error: 'Не знайдено' });
      const what = row.kind === 'insurance' ? 'Страховку' : 'Медогляд';
      const msg = status === 'confirmed'
        ? `${what} ${row.name} прийнято, діє до ${new Date(row.valid_until).toLocaleDateString('uk-UA')}.`
        : `${what} ${row.name} не прийнято. Завантажте чітке фото чинної довідки.`;
      notifyParent(Number(row.participant_id), 'health', msg).catch(() => {});
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'Не вдалося оновити' });
    }
  });
}
