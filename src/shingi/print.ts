import { BELT_LABELS, type BeltCode } from '../../api/_shingi/belts';
import { groupLabel } from '../../api/_shingi/rules';

/** Друк списків для суддів і грамот: окреме вікно з готовою до друку сторінкою (звідти ж зберігають PDF). */
export type PrintRow = {
  id: number; full_name: string; club: string | null; age: number | null; weight_kg: number | null; belt: string | null;
  block: 'kids' | 'open'; group_key: string | null; status: string; fights_count?: number | null;
};
type PrintEvent = { title: string; event_date: string; address: string | null; schedule_json: { kids?: string; open?: string } | null };

const esc = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const longDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' });
const FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Golos+Text:wght@400;500;600&display=swap">';

function open(title: string, css: string, body: string) {
  const w = window.open('', '_blank');
  if (!w) throw new Error('Браузер заблокував вікно друку. Дозвольте спливні вікна для сайту.');
  w.document.write(`<!doctype html><html lang="uk"><head><meta charset="utf-8"><title>${esc(title)}</title>${FONTS}<style>
    *{box-sizing:border-box}body{margin:0;background:#ddd;color:#111;font-family:"Golos Text",Arial,sans-serif}
    .bar{position:sticky;top:0;display:flex;gap:16px;align-items:center;justify-content:center;padding:12px;background:#111;color:#fff;font-size:15px}
    .bar button{min-height:44px;padding:0 24px;border:0;background:#c10000;color:#fff;font:600 16px "Golos Text",Arial;cursor:pointer}
    @media print{body{background:#fff}.bar{display:none}}
    ${css}</style></head><body><div class="bar"><button onclick="print()">Друкувати</button><span>Щоб зберегти файл, обери в принтері «Зберегти як PDF»</span></div>${body}</body></html>`);
  w.document.close();
}

export function printGroups(event: PrintEvent, rows: PrintRow[]) {
  const active = rows.filter((r) => ['submitted', 'paid', 'fought', 'no_show'].includes(r.status) && r.group_key);
  if (!active.length) throw new Error('Груп ще немає. Спершу натисніть «Сформувати групи».');
  const by = new Map<string, PrintRow[]>();
  active.forEach((r) => by.set(r.group_key!, [...(by.get(r.group_key!) ?? []), r]));
  const part = (block: 'kids' | 'open') => [...by].filter(([k]) => k.startsWith(block)).sort(([a], [b]) => a.localeCompare(b, 'uk', { numeric: true }));
  const section = (block: 'kids' | 'open', name: string) => {
    const list = part(block);
    if (!list.length) return '';
    return `<h2>${name}${event.schedule_json?.[block] ? `, початок о ${esc(event.schedule_json[block])}` : ''}</h2>` + list.map(([key, m]) => `
      <table><caption>${esc(groupLabel(key))}</caption><thead><tr><th>№</th><th class="n">Боєць</th><th class="n">Клуб</th><th>Вік</th><th>Вага</th><th class="b">Пояс</th><th class="f">Бої</th></tr></thead><tbody>
      ${m.map((r, i) => `<tr><td>${i + 1}</td><td class="n"><b>${esc(r.full_name)}</b></td><td class="n">${esc(r.club)}</td><td>${r.age ?? '?'}</td><td>${r.weight_kg ?? '?'}</td><td class="b">${esc(r.belt && r.belt in BELT_LABELS ? BELT_LABELS[r.belt as BeltCode] : '')}</td><td class="f"></td></tr>`).join('')}
      </tbody></table>`).join('');
  };
  open(`Групи ${event.event_date}`, `
    @page{size:A4;margin:12mm}.page{width:210mm;margin:16px auto;padding:12mm;background:#fff}@media print{.page{width:auto;margin:0;padding:0}}
    h1{font:700 26px Oswald,Arial;margin:0}p{margin:4px 0 0}h2{font:600 19px Oswald,Arial;margin:22px 0 8px;border-bottom:2px solid #111;padding-bottom:4px}
    table{width:100%;border-collapse:collapse;margin:0 0 14px;font-size:13px;break-inside:avoid}caption{text-align:left;font-weight:600;font-size:14px;padding:6px 0}
    th,td{border:1px solid #777;padding:6px;text-align:center}.n,.b{text-align:left}.f{width:34%}th{font-size:12px;background:#eee}`,
    `<div class="page"><h1>${esc(event.title)}</h1><p>${esc([longDate(event.event_date), event.address].filter(Boolean).join(', '))}</p>${section('kids', 'Діти, блок Kids')}${section('open', 'Дорослі, блок Open')}</div>`);
}

export function printCertificates(event: PrintEvent, rows: PrintRow[], onlyFought: boolean) {
  const list = rows.filter((r) => (onlyFought ? r.status === 'fought' : ['submitted', 'paid', 'fought'].includes(r.status)))
    .sort((a, b) => String(a.club).localeCompare(String(b.club), 'uk') || a.full_name.localeCompare(b.full_name, 'uk'));
  if (!list.length) throw new Error(onlyFought ? 'Ще нікого не відмічено у «Дні події».' : 'Заявок ще немає.');
  open(`Грамоти ${event.event_date}`, `
    @page{size:A4 landscape;margin:0}
    .c{position:relative;width:297mm;height:209mm;margin:16px auto;padding:22mm 30mm;background:#fff;overflow:hidden;text-align:center;display:flex;flex-direction:column;align-items:center;break-after:page;print-color-adjust:exact;-webkit-print-color-adjust:exact}
    @media print{.c{margin:0}}.c:last-child{break-after:auto}
    .c::before{content:"";position:absolute;inset:9mm;border:1.2mm solid #b08a1c}.c::after{content:"";position:absolute;inset:11.5mm;border:.3mm solid #b08a1c}
    .k{position:absolute;right:16mm;top:50%;transform:translateY(-50%);font:700 70mm/1 "Noto Serif JP","Yu Mincho",serif;color:#f4eedb;width:70mm;word-break:break-all}
    .c>*:not(.k){position:relative;z-index:1}.g{font:700 26mm/1 Oswald,Arial;margin-top:5mm;letter-spacing:.02em}.s{font:600 7mm Oswald,Arial;color:#a3101a;margin-top:4mm}
    .w{font-size:5mm;margin-top:9mm;color:#444}.nm{font:600 15mm/1.15 Oswald,Arial;margin-top:3mm}.cl{font-size:5.4mm;margin-top:2mm;color:#333}
    .t{font-size:5.4mm;line-height:1.5;max-width:190mm;margin-top:7mm}.b{margin-top:auto;width:100%;display:flex;justify-content:space-between;align-items:flex-end;font-size:4.6mm;text-align:left}.sg{width:70mm;border-top:.3mm solid #111;padding-top:2mm;text-align:center}`,
    list.map((r) => `<section class="c"><span class="k">心<br>技</span><div class="g">ГРАМОТА</div><div class="s">SHIN GI. Дух і майстерність</div>
      <div class="w">вручається</div><div class="nm">${esc(r.full_name)}</div><div class="cl">${r.club && r.club !== 'Без клубу' ? esc(r.club) : ''}</div>
      <div class="t">за участь у спаринг-дні з кіокушин карате, за сміливість вийти на татамі й повагу до кожного, з ким довелося битися.</div>
      <div class="b"><div>${esc(longDate(event.event_date))}<br>Київ</div><div class="sg">Ігор Котляревський, організатор</div></div></section>`).join(''));
}
