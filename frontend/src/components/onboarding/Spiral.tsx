// Spirale tracée une seule fois à l'arrivée sur la page (spec D2 §3.2).
// Sans mouvement quand le système le demande : elle s'affiche alors entière.

export default function Spiral({ animate, className = '' }: { animate: boolean; className?: string }) {
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 100 100" className={`pointer-events-none ${className}`}>
      <path
        d="M50 50 a4 4 0 0 1 8 0 a8 8 0 0 1 -16 0 a12 12 0 0 1 24 0 a16 16 0 0 1 -32 0 a20 20 0 0 1 40 0 a24 24 0 0 1 -48 0 a28 28 0 0 1 56 0"
        pathLength={1}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        className={animate ? 'zayan-spiral-draw' : undefined}
      />
    </svg>
  );
}
