// Bord en vague du panneau prune (spec D2 §3.2) : posé à l'intérieur du
// panneau, il le découpe avec la couleur du fond de page, et un fil clair suit
// la vague côté prune. Décoratif.

// fillClassName : couleur du fond voisin (gris de l'espace par défaut, blanc sur la présentation).
type Props = { orientation: 'vertical' | 'horizontal'; fillClassName?: string };

/** Fond du panneau prune qui porte la vague (connexion et assistant). */
export const PRUNE_PANEL = 'bg-[linear-gradient(180deg,#9B0762_0%,#74054a_58%,#4b0230_100%)] text-white';

export default function WaveDivider({ orientation, fillClassName = 'fill-cockpit-surface' }: Props) {
  if (orientation === 'vertical') {
    return (
      <svg
        aria-hidden
        focusable="false"
        viewBox="0 0 64 800"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-y-0 left-0 h-full w-12 xl:w-16"
      >
        <path d="M0,0 H40 C10,110 10,190 34,290 C58,390 58,470 30,570 C6,660 12,740 36,800 H0 Z" className={fillClassName} />
        <path
          d="M52,0 C22,110 22,190 46,290 C70,390 70,470 42,570 C18,660 24,740 48,800"
          fill="none"
          stroke="white"
          strokeOpacity="0.28"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }
  return (
    <svg
      aria-hidden
      focusable="false"
      viewBox="0 0 800 48"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-6 w-full"
    >
      <path d="M0,48 V30 C120,6 230,6 360,26 C490,46 610,44 800,18 V48 Z" className={fillClassName} />
      <path
        d="M0,20 C120,-4 230,-4 360,16 C490,36 610,34 800,8"
        fill="none"
        stroke="white"
        strokeOpacity="0.3"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
