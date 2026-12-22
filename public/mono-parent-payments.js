(() => {
  const API_URL = '/api/parent/payments/monobank-invoice';
  const STATUS_URL = '/api/parent/payments/monobank-status';
  const CONFIG_URL = '/api/parent/payments/monobank-config';
  const installedButtons = new WeakSet();
  let stylesReady = false;
  let returnStatusChecked = false;
  let configLoaded = false;
  let paymentsEnabled = true;
  let configPromise = null;
  // комісію банку сплачує платник; ставку і ціну місяця віддає сервер (monobank-config)
  let feePercent = 1.3;
  let monthlyFee = 2500;
  let monthlyPrice = 2500;
  let discountPercent = 0;
  let discountLabel = '';
  let fullPrice = 2500;
  let credit = 0;

  function quote(base) {
    const b = Math.round(Number(base));
    if (!(b > 0) || feePercent <= 0) return { base: b > 0 ? b : 0, fee: 0, total: b > 0 ? b : 0 };
    const total = Math.ceil(b / (1 - feePercent / 100) - 1e-9);
    return { base: b, fee: total - b, total };
  }

  const normalize = (value) => String(value || '').trim().toLowerCase();

  function isParentPage() {
    return window.location.pathname === '/parent' || window.location.pathname.startsWith('/parent/');
  }

  function isPaymentButton(button) {
    if (button.dataset && button.dataset.bbMonoPay === 'true') return true;
    const text = normalize(button.textContent);
    return (
      (text.includes('оплат') && text.includes('онлайн')) ||
      (text.includes('рћрї') && text.includes('рѕрЅ')) ||
      (text.includes('monobank') && text.includes('оплат'))
    );
  }

  const currentToken = () => window.localStorage.getItem('parent_token') || '';
  let configToken = null;

  async function loadPaymentConfig() {
    // ціна місяця залежить від того, хто увійшов: після зміни токена конфіг читаємо заново
    if (configToken !== null && configToken !== currentToken()) {
      configLoaded = false;
      configPromise = null;
    }
    configToken = currentToken();
    if (configLoaded) return paymentsEnabled;
    if (configPromise) return configPromise;

    configPromise = fetch(CONFIG_URL, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'include',
      headers: getAuthHeaders(),
    })
      .then((response) => response.ok ? response.json() : {})
      .then((data) => {
        paymentsEnabled = data.enabled !== false && data.monobankPaymentsEnabled !== false;
        if (Number.isFinite(Number(data.feePercent)) && Number(data.feePercent) >= 0) feePercent = Number(data.feePercent);
        if (Number(data.monthlyFeeUah) > 0) monthlyFee = Number(data.monthlyFeeUah);
        // ціна місяця для цього батька: знижка УБД або 2+ дітей (не складаються), рахує сервер
        if (Number(data.monthlyPriceUah) > 0) monthlyPrice = Number(data.monthlyPriceUah);
        else monthlyPrice = monthlyFee;
        credit = Number(data.creditUah) > 0 ? Number(data.creditUah) : 0;
        fullPrice = Number(data.monthlyFullUah) > 0 ? Number(data.monthlyFullUah) : monthlyPrice;
        discountPercent = Number(data.discountPercent) > 0 ? Number(data.discountPercent) : 0;
        discountLabel = data.discountLabel ? String(data.discountLabel) : '';
        configLoaded = true;
        return paymentsEnabled;
      })
      .catch(() => {
        paymentsEnabled = true;
        configLoaded = true;
        return paymentsEnabled;
      });

    return configPromise;
  }

  function hidePaymentButton(button) {
    const panel = button.closest('.bb-mono-panel');
    if (panel) {
      panel.remove();
      return;
    }

    button.dataset.bbMonoHidden = 'true';
    button.hidden = true;
    button.style.display = 'none';
  }

  function ensureStyles() {
    if (stylesReady) return;
    stylesReady = true;

    const style = document.createElement('style');
    style.textContent = `
      .bb-mono-panel {
        display: grid;
        gap: 10px;
        min-width: min(100%, 280px);
      }
      .bb-mono-row {
        display: flex;
        align-items: center;
        gap: 10px;
        justify-content: flex-end;
        flex-wrap: wrap;
      }
      .bb-mono-amount {
        width: 140px;
        border: 1px solid rgba(255,255,255,.1);
        border-radius: 16px;
        background: rgba(0,0,0,.45);
        color: #fff;
        padding: 14px 16px;
        font-size: 14px;
        font-weight: 900;
        outline: none;
      }
      .bb-mono-amount:focus {
        border-color: rgba(239,68,68,.85);
        box-shadow: 0 0 0 4px rgba(239,68,68,.16);
      }
      .bb-mono-caption {
        color: rgba(161,161,170,.95);
        font-size: 10px;
        font-weight: 900;
        letter-spacing: .12em;
        text-transform: uppercase;
        text-align: right;
      }
      .bb-mono-status {
        min-height: 16px;
        color: #ef4444;
        font-size: 11px;
        font-weight: 800;
        text-align: right;
      }
      .bb-mono-status[data-ok="true"] {
        color: #22c55e;
      }
      .bb-mono-result {
        position: fixed;
        z-index: 2147483000;
        top: 18px;
        right: 18px;
        width: min(420px, calc(100vw - 36px));
        border: 1px solid rgba(255,255,255,.12);
        border-radius: 22px;
        background: rgba(10,10,12,.94);
        color: #fff;
        box-shadow: 0 22px 70px rgba(0,0,0,.46), 0 0 0 1px rgba(239,68,68,.08) inset;
        backdrop-filter: blur(18px);
        padding: 18px 18px 16px;
        display: grid;
        grid-template-columns: 42px 1fr auto;
        gap: 14px;
        align-items: start;
        transform: translateY(-12px);
        opacity: 0;
        animation: bbMonoResultIn .28s ease forwards;
      }
      .bb-mono-result__mark {
        width: 42px;
        height: 42px;
        border-radius: 16px;
        display: grid;
        place-items: center;
        font-size: 22px;
        font-weight: 1000;
        background: rgba(239,68,68,.18);
        color: #ff2a36;
      }
      .bb-mono-result[data-kind="success"] .bb-mono-result__mark {
        background: rgba(34,197,94,.16);
        color: #22c55e;
      }
      .bb-mono-result[data-kind="pending"] .bb-mono-result__mark {
        background: rgba(37,99,235,.18);
        color: #3b82f6;
      }
      .bb-mono-result__title {
        margin: 0 0 5px;
        font-size: 17px;
        line-height: 1.15;
        font-weight: 1000;
        letter-spacing: 0;
      }
      .bb-mono-result__text {
        margin: 0;
        color: rgba(228,228,231,.76);
        font-size: 13px;
        line-height: 1.45;
        font-weight: 700;
      }
      .bb-mono-result__close {
        border: 0;
        width: 34px;
        height: 34px;
        border-radius: 12px;
        background: rgba(255,255,255,.07);
        color: rgba(255,255,255,.78);
        cursor: pointer;
        font-size: 20px;
        line-height: 1;
      }
      .bb-mono-result__close:hover {
        background: rgba(255,255,255,.12);
        color: #fff;
      }
      @keyframes bbMonoResultIn {
        to { transform: translateY(0); opacity: 1; }
      }
      @media (max-width: 720px) {
        .bb-mono-row {
          justify-content: stretch;
        }
        .bb-mono-panel,
        .bb-mono-amount,
        .bb-mono-row button {
          width: 100%;
        }
        .bb-mono-caption,
        .bb-mono-status {
          text-align: left;
        }
        .bb-mono-result {
          top: auto;
          right: 12px;
          bottom: 12px;
          width: calc(100vw - 24px);
          grid-template-columns: 38px 1fr auto;
          border-radius: 18px;
          padding: 15px;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function getAuthHeaders() {
    const token = window.localStorage.getItem('parent_token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  function lockButton(button, locked) {
    button.disabled = locked;
    button.style.opacity = locked ? '.72' : '';
    button.style.cursor = locked ? 'wait' : '';
  }

  function showResultBanner(kind, title, text) {
    ensureStyles();
    document.querySelectorAll('.bb-mono-result').forEach((node) => node.remove());

    const banner = document.createElement('section');
    banner.className = 'bb-mono-result';
    banner.dataset.kind = kind;
    banner.setAttribute('role', 'status');
    banner.setAttribute('aria-live', 'polite');

    const mark = document.createElement('div');
    mark.className = 'bb-mono-result__mark';
    mark.textContent = kind === 'success' ? '✓' : kind === 'pending' ? '…' : '!';

    const content = document.createElement('div');
    const heading = document.createElement('h3');
    heading.className = 'bb-mono-result__title';
    heading.textContent = title;
    const description = document.createElement('p');
    description.className = 'bb-mono-result__text';
    description.textContent = text;
    content.appendChild(heading);
    content.appendChild(description);

    const close = document.createElement('button');
    close.className = 'bb-mono-result__close';
    close.type = 'button';
    close.setAttribute('aria-label', 'Закрити повідомлення');
    close.textContent = '×';
    close.addEventListener('click', () => banner.remove());

    banner.appendChild(mark);
    banner.appendChild(content);
    banner.appendChild(close);
    document.body.appendChild(banner);
  }

  function statusCopy(status) {
    switch (status) {
      case 'success':
        return {
          kind: 'success',
          title: 'Оплату підтверджено',
          text: 'Дякуємо, платіж зараховано. Кабінет зараз оновиться і покаже статус оплачено.',
        };
      case 'hold':
        return {
          kind: 'pending',
          title: 'Кошти заблоковано',
          text: 'Monobank підтвердив hold-платіж. Остаточне списання робиться після підтвердження.',
        };
      case 'processing':
      case 'created':
        return {
          kind: 'pending',
          title: 'Оплата обробляється',
          text: 'Monobank ще підтверджує платіж. Оновіть кабінет за хвилину.',
        };
      case 'failure':
      case 'expired':
      case 'reversed':
        return {
          kind: 'error',
          title: 'Оплата не зарахована',
          text: 'Платіж не пройшов або був скасований. Спробуйте ще раз або напишіть тренеру.',
        };
      default:
        return {
          kind: 'pending',
          title: 'Статус оплати',
          text: status ? `Поточний статус Monobank: ${status}.` : 'Перевіряємо платіж у Monobank.',
        };
    }
  }

  async function checkReturnStatus() {
    if (returnStatusChecked || !isParentPage()) return;

    const params = new URLSearchParams(window.location.search);
    if (params.get('payment') !== 'monobank') return;

    returnStatusChecked = true;
    const reference = params.get('invoice') || params.get('reference') || params.get('invoiceId');
    if (!reference) {
      showResultBanner('error', 'Не знайшли рахунок', 'Повернення з Monobank було без номера платежу. Перевірте оплату трохи пізніше.');
      return;
    }

    showResultBanner('pending', 'Перевіряємо оплату', 'Звіряємо статус платежу з Monobank.');

    try {
      const queryKey = reference.startsWith('p2_') ? 'invoiceId' : 'reference';
      const response = await fetch(`${STATUS_URL}?${queryKey}=${encodeURIComponent(reference)}`, {
        method: 'GET',
        credentials: 'include',
        headers: getAuthHeaders(),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Не вдалося перевірити оплату');

      const copy = statusCopy(data.status);
      showResultBanner(copy.kind, copy.title, copy.text);
      if (data.status === 'success') {
        window.setTimeout(() => window.location.reload(), 1800);
      }
    } catch (error) {
      showResultBanner(
        'error',
        'Не вдалося перевірити оплату',
        error?.message || 'Платіж міг пройти, але сайт зараз не отримав статус. Оновіть кабінет за хвилину.'
      );
    } finally {
      const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
      window.history.replaceState({}, '', cleanUrl);
    }
  }

  function install(button) {
    if (!paymentsEnabled) {
      hidePaymentButton(button);
      return;
    }
    if (installedButtons.has(button)) return;
    installedButtons.add(button);
    ensureStyles();

    const parent = button.parentElement;
    if (!parent) return;

    parent.style.flexWrap = 'wrap';
    parent.style.gap = parent.style.gap || '24px';

    const panel = document.createElement('div');
    panel.className = 'bb-mono-panel';

    const caption = document.createElement('div');
    caption.className = 'bb-mono-caption';
    caption.textContent = (discountPercent > 0
      ? `Абонемент на місяць: ${monthlyFee} грн − ${discountPercent}% (${discountLabel}) = ${fullPrice} грн`
      : `Абонемент на місяць: ${fullPrice} грн`) + (credit > 0 ? `. Перенесено за хворобу: ${credit} грн, до сплати ${monthlyPrice} грн` : '');

    const row = document.createElement('div');
    row.className = 'bb-mono-row';

    const amountInput = document.createElement('input');
    amountInput.className = 'bb-mono-amount';
    amountInput.type = 'number';
    amountInput.min = '1';
    amountInput.max = '100000';
    amountInput.step = '10';
    amountInput.inputMode = 'decimal';
    // Одна кнопка з готовою сумою абонемента; інша сума — тільки якщо батьки самі відкриють поле.
    amountInput.value = String(monthlyPrice);
    amountInput.setAttribute('aria-label', 'Сума оплати в гривнях');

    const month = document.createElement('button');
    month.type = 'button';
    month.className = 'bb-mono-caption';
    month.style.cssText = 'cursor:pointer;background:none;border:0;padding:0;text-transform:none;letter-spacing:0;font-size:13px;font-weight:600;text-decoration:underline;color:#a1a1aa;justify-self:start;';
    month.textContent = 'Інша сума';
    amountInput.hidden = true;
    amountInput.style.display = 'none';
    month.addEventListener('click', () => {
      const show = amountInput.hidden;
      amountInput.hidden = !show;
      amountInput.style.display = show ? '' : 'none';
      month.textContent = show ? 'Сума абонемента' : 'Інша сума';
      if (show) {
        amountInput.focus();
        amountInput.select();
      } else {
        amountInput.value = String(monthlyPrice);
        amountInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });

    const breakdown = document.createElement('div');
    breakdown.className = 'bb-mono-caption';
    breakdown.style.cssText = 'text-transform:none;letter-spacing:0;font-size:12px;line-height:1.5;font-weight:700;';
    const renderBreakdown = () => {
      const q = quote(String(amountInput.value || '').replace(',', '.'));
      breakdown.textContent = q.base > 0 && q.fee > 0
        ? `${q.base} грн + комісія банку ${feePercent}% (${q.fee} грн)`
        : '';
      if (!button.disabled) {
        button.textContent = q.total > 0 ? `Оплатити ${q.total} грн карткою` : 'Оплатити карткою';
      }
    };
    amountInput.addEventListener('input', renderBreakdown);
    renderBreakdown();

    const status = document.createElement('div');
    status.className = 'bb-mono-status';

    button.type = 'button';
    button.dataset.bbMonoPay = 'true';

    row.appendChild(amountInput);
    row.appendChild(button);
    panel.appendChild(caption);
    panel.appendChild(row);
    panel.appendChild(breakdown);
    panel.appendChild(month);
    panel.appendChild(status);
    parent.appendChild(panel);

    button.addEventListener('click', async (event) => {
      event.preventDefault();
      event.stopPropagation();

      const amount = Number(String(amountInput.value || '').replace(',', '.'));
      if (!Number.isFinite(amount) || amount < 1 || amount > 100000) {
        status.dataset.ok = 'false';
        status.textContent = 'Вкажіть суму від 1 до 100000 грн';
        amountInput.focus();
        return;
      }

      window.localStorage.setItem('bb_mono_last_amount', String(amount));
      status.dataset.ok = 'true';
      status.textContent = 'Створюємо рахунок monobank...';
      lockButton(button, true);

      try {
        const response = await fetch(API_URL, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeaders(),
          },
          body: JSON.stringify({ amount }),
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok || !data.pageUrl) {
          throw new Error(data.error || 'Не вдалося створити рахунок');
        }

        status.dataset.ok = 'true';
        status.textContent = 'Переходимо до оплати...';
        window.location.assign(data.pageUrl);
      } catch (error) {
        status.dataset.ok = 'false';
        status.textContent = error?.message || 'Оплата тимчасово недоступна';
        lockButton(button, false);
      }
    });
  }

  function scan() {
    if (!isParentPage()) return;
    if (!configLoaded || configToken !== currentToken()) {
      loadPaymentConfig().then(scan);
      return;
    }

    document.querySelectorAll('button').forEach((button) => {
      if (!isPaymentButton(button)) return;
      if (!paymentsEnabled) {
        hidePaymentButton(button);
        return;
      }
      install(button);
    });
  }

  const observer = new MutationObserver(scan);
  observer.observe(document.documentElement, { childList: true, subtree: true });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      scan();
      checkReturnStatus();
    });
  } else {
    scan();
    checkReturnStatus();
  }
})();
