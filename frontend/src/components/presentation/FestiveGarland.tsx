// Guirlande lumineuse de Noël, en haut du panneau prune de l'accueil (période
// des fêtes : lib/fetes/noel). Décorative : cachée aux lecteurs d'écran. Les
// ampoules s'allument l'une après l'autre au chargement puis scintillent
// (globals.css, .zayan-bulb), allumées et fixes si l'appareil demande moins
// d'animations.

import { garlandBulbs, garlandPath } from '@/src/lib/fetes/noel';

const SHAPE = { swags: 4, depth: 9 };
// Repère du dessin : 100 de large, assez haut pour le creux des festons.
const VIEW_HEIGHT = 20;
const PATH = garlandPath(SHAPE);
const BULBS = garlandBulbs({ ...SHAPE, perSwag: 3 });
// Or, blanc chaud, rose : les lumières ressortent sur le prune.
const COLORS = ['#FFD166', '#FFF1C9', '#FF9CCB'];

export default function FestiveGarland() {
  return (
    <div aria-hidden data-guirlande className="pointer-events-none absolute inset-x-0 top-0 h-11 lg:h-14">
      <svg viewBox={`0 0 100 ${VIEW_HEIGHT}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
        <path d={PATH} fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      </svg>
      {BULBS.map((bulb, i) => {
        const color = COLORS[i % COLORS.length];
        return (
          <span
            key={i}
            className="absolute flex -translate-x-1/2 flex-col items-center"
            style={{ left: `${bulb.x}%`, top: `${(bulb.y / VIEW_HEIGHT) * 100}%` }}
          >
            <span className="h-1 w-1.5 rounded-[1px] bg-white/50" />
            <span
              className="zayan-bulb h-3 w-2 rounded-full lg:h-3.5 lg:w-2.5"
              style={{ backgroundColor: color, boxShadow: `0 0 10px 2px ${color}99`, animationDelay: `${i * 0.09}s, ${1.5 + (i % 4) * 0.7}s` }}
            />
          </span>
        );
      })}
    </div>
  );
}
