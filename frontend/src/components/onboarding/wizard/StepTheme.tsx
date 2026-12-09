// Étape 3 : le thème du site (spec D2 §3.2). Les thèmes en vignettes,
// boutons radio ; le thème conseillé d'après les réponses porte une étiquette.
'use client';

import SiteMiniature from '@/src/components/onboarding/SiteMiniature';
import { THEME_META, THEMES } from '@/src/lib/storefront/themes';
import type { ThemeId } from '@/src/lib/storefront/tokens';

type Props = {
  theme: ThemeId;
  recommended: ThemeId;
  name: string;
  slug: string;
  text: string;
  onChange: (theme: ThemeId) => void;
};

export default function StepTheme({ theme, recommended, name, slug, text, onChange }: Props) {
  return (
    <div>
      <div role="radiogroup" aria-label="Thème du site" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
        {THEMES.map((id) => {
          const meta = THEME_META[id];
          return (
            <label
              key={id}
              className="relative flex cursor-pointer flex-col rounded-xl border-2 border-transparent bg-cockpit-surface-lowest p-1.5 ring-1 ring-cockpit-outline-variant/50 transition-colors hover:ring-cockpit-primary-container has-[:checked]:border-cockpit-primary-container has-[:checked]:ring-0 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-cockpit-primary-container"
            >
              <input
                type="radio"
                name="theme"
                value={id}
                checked={theme === id}
                onChange={() => onChange(id)}
                className="absolute inset-0 cursor-pointer appearance-none opacity-0"
              />
              <div aria-hidden>
                <SiteMiniature theme={id} name={name} slug={slug} text={text} showAddress={false} />
              </div>
              <span className="mt-2 px-1 text-sm font-semibold">{meta.name}</span>
              <span className="px-1 text-xs leading-snug text-cockpit-on-surface-variant">{meta.tagline}</span>
              {id === recommended && (
                <span className="mx-1 mb-1 mt-1.5 w-fit rounded-full bg-cockpit-primary-fixed/60 px-2 py-0.5 text-[11px] font-semibold text-cockpit-primary-container">
                  Conseillé pour vous
                </span>
              )}
            </label>
          );
        })}
      </div>
      <p className="mt-4 text-sm text-cockpit-on-surface-variant">Vous pourrez en changer à tout moment dans Mon site.</p>
    </div>
  );
}
