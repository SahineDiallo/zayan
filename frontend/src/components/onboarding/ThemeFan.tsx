// Les trois thèmes en éventail, immobiles (spec D2 §3.2) : un exemple de site
// par thème, avec le texte d'accueil qu'il recevrait.

import SiteMiniature from './SiteMiniature';
import { sellsText, slugFromName, type SellsKey } from '@/src/lib/onboarding/sells';
import type { ThemeId } from '@/src/lib/storefront/tokens';

const EXAMPLES: { theme: ThemeId; name: string; sells: SellsKey[]; place: string }[] = [
  { theme: 'KARITE', name: 'Atelier Nafi', sells: ['soins', 'cheveux'], place: 'left-0 top-[12%] -rotate-[7deg] origin-bottom-right' },
  { theme: 'SALOUM', name: 'Maison Saly', sells: ['parfums'], place: 'right-0 top-[12%] rotate-[7deg] origin-bottom-left' },
  { theme: 'BISSAP', name: 'Studio Awa', sells: ['maquillage'], place: 'left-1/2 top-0 z-10 -translate-x-1/2' },
];

export default function ThemeFan() {
  return (
    <div className="relative mx-auto aspect-[16/11] w-full max-w-[34rem]">
      <p className="sr-only">Trois exemples de sites : thèmes Karité, Saloum et Bissap.</p>
      <div aria-hidden>
        {EXAMPLES.map(({ theme, name, sells, place }) => (
          <SiteMiniature
            key={theme}
            theme={theme}
            name={name}
            slug={slugFromName(name)}
            text={sellsText(sells)}
            showAddress={false}
            className={`absolute w-[58%] ${place}`}
          />
        ))}
      </div>
    </div>
  );
}
