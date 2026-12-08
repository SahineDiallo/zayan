// Séparations de la page de présentation (décor, aria-hidden) :
// - Curve : arc doux entre deux sections claires ;
// - Wave : vague pour entrer dans une section sombre et en sortir.
// La forme prend la couleur de la section suivante (`to`) sur le fond de la précédente (`from`).

export type Tone = 'white' | 'soft' | 'dark' | 'prune';

const BACKGROUND: Record<Tone, string> = {
  white: 'bg-white',
  soft: 'bg-zayan-soft',
  dark: 'bg-zayan-night',
  prune: 'bg-zayan',
};
const FILL: Record<Tone, string> = {
  white: 'fill-white',
  soft: 'fill-zayan-soft',
  dark: 'fill-zayan-night',
  prune: 'fill-zayan',
};

function Edge({ from, to, path }: { from: Tone; to: Tone; path: string }) {
  return (
    <div aria-hidden className={BACKGROUND[from]}>
      <svg viewBox="0 0 1440 72" preserveAspectRatio="none" focusable="false" className="block h-8 w-full md:h-14">
        <path d={path} className={FILL[to]} />
      </svg>
    </div>
  );
}

export default function Curve({ from, to }: { from: Tone; to: Tone }) {
  return <Edge from={from} to={to} path="M0,72 C360,6 1080,6 1440,72 Z" />;
}

export function Wave({ from, to }: { from: Tone; to: Tone }) {
  return (
    <Edge
      from={from}
      to={to}
      path="M0,72 V42 C170,8 350,6 540,32 C730,58 900,66 1090,42 C1260,20 1360,16 1440,26 V72 Z"
    />
  );
}
