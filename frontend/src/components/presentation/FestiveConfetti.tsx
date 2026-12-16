'use client';
// Confettis de fin d'année sur l'appel final de l'accueil : ils éclatent une
// fois par visite (sessionStorage), quand la moitié de l'appel est à l'écran,
// puis disparaissent. Rien si l'appareil demande moins d'animations.
// Décoratifs : cachés aux lecteurs d'écran, derrière le texte et les boutons.

import { useEffect, useRef, useState, type CSSProperties } from 'react';

const STORAGE_KEY = 'zayan-confettis-vus';
const COLORS = ['#FFD166', '#FF9CCB', '#FFF1C9', '#FFFFFF'];
const BURST_MS = 4500;

// Trajectoires fixes : chaque confetti part dans une direction différente
// (angle d'or), monte, puis retombe en tournant.
const PIECES = Array.from({ length: 40 }, (_, i) => {
  const angle = (i * 137.5 * Math.PI) / 180;
  const speed = 0.55 + ((i * 37) % 45) / 100;
  const dy = -(Math.abs(Math.sin(angle)) * speed * 220 + 60);
  return {
    color: COLORS[i % COLORS.length],
    round: i % 3 === 0,
    style: {
      '--dx': `${Math.round(Math.cos(angle) * speed * 380)}px`,
      '--dy': `${Math.round(dy)}px`,
      '--fall': `${Math.round(dy + 380 + (i % 5) * 40)}px`,
      '--rot': `${(i % 2 ? 1 : -1) * (180 + ((i * 53) % 180))}deg`,
      '--c-duration': `${(2.6 + (i % 7) * 0.15).toFixed(2)}s`,
      '--c-delay': `${((i % 6) * 0.04).toFixed(2)}s`,
    } as CSSProperties,
  };
});

export default function FestiveConfetti() {
  const ref = useRef<HTMLDivElement>(null);
  const [burst, setBurst] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    try {
      if (sessionStorage.getItem(STORAGE_KEY)) return;
    } catch {
      // Stockage refusé : les confettis éclatent à chaque chargement.
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        try {
          sessionStorage.setItem(STORAGE_KEY, '1');
        } catch {
          // Voir plus haut.
        }
        setBurst(true);
        timer = setTimeout(() => setBurst(false), BURST_MS);
      },
      { threshold: 0.5 },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, []);

  return (
    <div ref={ref} aria-hidden data-confettis className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      {burst &&
        PIECES.map((piece, i) => (
          <span
            key={i}
            className={`zayan-confetti absolute left-1/2 top-[38%] block ${piece.round ? 'h-2 w-2 rounded-full' : 'h-3 w-1.5 rounded-[1px]'}`}
            style={{ ...piece.style, backgroundColor: piece.color }}
          />
        ))}
    </div>
  );
}
