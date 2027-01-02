/* Посилання на довідники енциклопедії. Стоїть у підвалі сторінок сайту. */
export const READS: [string, string][] = [
  ['/encyclopedia/tekhnika', 'Удари, блоки і стійки'],
  ['/encyclopedia/kata', 'Ката за поясами'],
  ['/encyclopedia/poiasy', 'Пояси і кю'],
  ['/encyclopedia/terminy', 'Терміни карате'],
  ['/encyclopedia/pravyla-kumite', 'Правила куміте'],
  ['/encyclopedia/kuma', 'Енциклопедія для дітей']
];

export default function KarateReads() {
  return (
    <nav aria-label="Почитати про карате" className="mx-auto mb-8 flex max-w-7xl flex-wrap items-center justify-center gap-x-5 border-b border-white/10 px-6 pb-6 text-sm font-medium text-zinc-400">
      <span className="flex min-h-11 items-center text-zinc-500">Про карате:</span>
      {READS.map(([h, t]) => (
        <a key={h} href={h} className="flex min-h-11 items-center underline decoration-white/25 underline-offset-4 hover:text-white">{t}</a>
      ))}
    </nav>
  );
}
