import { hasSilverStripe, normalizeBeltName } from '../belts';

const TONES: Array<[string, string, string]> = [
  ['Білий', '#f4f4f5', '#c9c9cf'],
  ['Оранжевий', '#f97316', '#c2530a'],
  ['Синій', '#2563eb', '#1a45ad'],
  ['Жовтий', '#facc15', '#c79d08'],
  ['Зелений', '#16a34a', '#0e7434'],
  ['Коричневий', '#8a4a1c', '#5f3110'],
  ['Чорний', '#1c1c1f', '#050506'],
];

/** Зав'язаний пояс у кольорі учня; срібляста смужка на кінці, якщо вона є. */
export const BeltIcon = ({ belt, className = '' }: { belt?: string | null; className?: string }) => {
  const name = normalizeBeltName(belt);
  const [, main, shade] = TONES.find(([key]) => name.includes(key)) || TONES[0];
  const edge = name.includes('Чорний') ? '#5a5a62' : shade;
  const tail = (d: string) => <path d={d} fill={main} stroke={edge} strokeWidth="1.5" strokeLinejoin="round" />;
  return (
    <svg viewBox="0 0 132 60" className={className} role="img" aria-label={`${name} пояс`}>
      {tail('M4 12 Q32 21 60 21 L60 35 Q32 35 4 26 Z')}
      {tail('M128 12 Q100 21 72 21 L72 35 Q100 35 128 26 Z')}
      {tail('M60 30 L72 36 L52 58 L38 51 Z')}
      {tail('M72 30 L60 36 L80 58 L94 51 Z')}
      {hasSilverStripe(belt) && <path d="M76.500 53.500 L90.200 46.700 L86.700 42.400 L72.700 49.200 Z" fill="#e4e4e7" stroke="#a1a1aa" strokeWidth=".8" />}
      <path d="M54 17 L78 17 L81 38 L51 38 Z" fill={main} stroke={edge} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M55 31 Q66 25 78 20" fill="none" stroke={edge} strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
};
