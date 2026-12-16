// Paillettes dorées qui tombent lentement sur le panneau prune de l'accueil,
// derrière le site et le téléphone (période des fêtes : lib/fetes/noel).
// Décoratives : cachées aux lecteurs d'écran ; fixes si l'appareil demande moins
// d'animations (globals.css, .zayan-fall et .zayan-sway).

import type { CSSProperties } from 'react';
import { sparkles } from '@/src/lib/fetes/noel';

const SPARKLES = sparkles(16);
// Or, or pâle, blanc chaud : comme les ampoules de la guirlande.
const TONES = ['#FFD166', '#F7C873', '#FFF1C9'];
// Étoile à quatre branches dans un carré de 10.
const STAR = 'M5 0C5.6 3.4 6.6 4.4 10 5C6.6 5.6 5.6 6.6 5 10C4.4 6.6 3.4 5.6 0 5C3.4 4.4 4.4 3.4 5 0Z';

export default function FestiveSparkles() {
  return (
    <div aria-hidden data-paillettes className="pointer-events-none absolute inset-0 overflow-hidden">
      {SPARKLES.map((sparkle, i) => {
        const color = TONES[sparkle.tone];
        const fall = {
          left: `${sparkle.left}%`,
          '--fall-duration': `${sparkle.duration}s`,
          '--fall-delay': `${sparkle.delay}s`,
          '--rest-y': `${sparkle.top}%`,
        } as CSSProperties;
        return (
          // Sur téléphone, le panneau est petit : dix paillettes suffisent.
          <span key={i} className={`zayan-fall absolute top-0 h-full ${i >= 10 ? 'hidden sm:block' : ''}`} style={fall}>
            <span className="zayan-sway block opacity-80" style={{ animationDelay: `${sparkle.delay / 3}s` }}>
              {sparkle.star ? (
                <svg viewBox="0 0 10 10" width={sparkle.size} height={sparkle.size} style={{ filter: `drop-shadow(0 0 3px ${color})` }}>
                  <path d={STAR} fill={color} />
                </svg>
              ) : (
                <span
                  className="block rounded-full"
                  style={{ width: sparkle.size / 2, height: sparkle.size / 2, backgroundColor: color, boxShadow: `0 0 6px 1px ${color}` }}
                />
              )}
            </span>
          </span>
        );
      })}
    </div>
  );
}
