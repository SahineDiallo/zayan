'use client';
// Onglet Style : thème (cadenas hors offre), couleur de la marque et
// association de polices, chacune écrite avec le nom de la boutique.

import { Check, Lock } from 'lucide-react';
import { useId, useState } from 'react';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import { usePlans } from '@/src/hooks/usePlans';
import { openPlanPrompt } from '@/src/lib/planLimits';
import { FONT_PAIRS, fontPairStyle } from '@/src/lib/storefront/fonts';
import { THEME_META, THEMES } from '@/src/lib/storefront/themes';
import { themeTokens } from '@/src/lib/storefront/tokens';
import type { FontIndex, StorefrontDocument, ThemeId } from '@/src/lib/storefront/types';
import { useEditor } from './EditorContext';

const SWATCHES = [
  { color: '#9B0762', name: 'Prune' },
  { color: '#B0174F', name: 'Bissap' },
  { color: '#B5562B', name: 'Terre cuite' },
  { color: '#9A7B2F', name: 'Or' },
  { color: '#2F5D50', name: 'Forêt' },
  { color: '#1E2A44', name: 'Indigo' },
];
const HEX = /^#[0-9A-Fa-f]{6}$/;

function ThemeThumb({ theme, color }: { theme: ThemeId; color: string }) {
  const tokens = themeTokens(theme, color);
  if (theme === 'THIOURAYE') {
    // Fond sombre, image encadrée d'un filet, titre clair centré, fondu.
    return (
      <div
        className="flex aspect-[4/3] flex-col items-center justify-center gap-1.5 overflow-hidden p-2"
        style={{ background: `linear-gradient(${tokens.surface} 60%, ${tokens.surfaceAlt})` }}
        aria-hidden
      >
        <span className="h-6 w-12 rounded-[2px] opacity-80 outline outline-1 outline-offset-2" style={{ background: tokens.brand, outlineColor: tokens.link }} />
        <span className="mt-1 block h-1.5 w-12" style={{ background: tokens.ink }} />
        <span className="block h-1 w-8 opacity-60" style={{ background: tokens.ink }} />
      </div>
    );
  }
  if (theme === 'TERANGA') {
    // Bannière en carte arrondie, sans décor, barre d'onglets en bas.
    return (
      <div className="flex aspect-[4/3] flex-col overflow-hidden" style={{ background: tokens.surface }} aria-hidden>
        <div className="flex flex-1 items-center p-2">
          <span className="flex flex-1 items-center gap-1.5 rounded-lg p-1.5" style={{ background: tokens.surfaceAlt }}>
            <span className="flex flex-1 flex-col gap-1">
              <span className="block h-1.5 w-10 rounded-full" style={{ background: tokens.ink }} />
              <span className="block h-1 w-7 rounded-full opacity-60" style={{ background: tokens.ink }} />
            </span>
            <span className="h-7 w-7 shrink-0 rounded-md opacity-70" style={{ background: tokens.brand }} />
          </span>
        </div>
        <div className="flex h-3 items-center justify-around border-t" style={{ borderColor: tokens.line }}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="h-1 w-1 rounded-full" style={{ background: i === 0 ? tokens.link : tokens.line }} />
          ))}
        </div>
      </div>
    );
  }
  const radius = theme === 'KARITE' ? '999px 999px 6px 6px' : '0';
  return (
    <div className="flex aspect-[4/3] flex-col overflow-hidden" style={{ background: theme === 'BISSAP' ? tokens.brand : tokens.surface }} aria-hidden>
      <div className={`flex flex-1 gap-1.5 p-2 ${theme === 'SALOUM' ? 'flex-col items-center' : 'items-center'}`}>
        <span className="h-8 w-7 shrink-0 opacity-70" style={{ background: theme === 'BISSAP' ? tokens.onBrand : tokens.brand, borderRadius: radius }} />
        <span className="flex flex-col gap-1">
          <span className="block h-1.5 w-10" style={{ background: theme === 'BISSAP' ? tokens.onBrand : tokens.ink }} />
          <span className="block h-1 w-7 opacity-60" style={{ background: theme === 'BISSAP' ? tokens.onBrand : tokens.ink }} />
        </span>
      </div>
      <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="block h-2.5 w-full" style={{ fill: tokens.surfaceAlt }}>
        {theme === 'KARITE' && <path d="M0 5 Q25 0 50 5 T100 5 V10 H0Z" />}
        {theme === 'BISSAP' && <path d="M0 10 L100 0 V10Z" />}
        {theme === 'SALOUM' && <path d="M0 10 Q50 0 100 10Z" />}
      </svg>
      <div className="h-3" style={{ background: tokens.surfaceAlt }} />
    </div>
  );
}

export default function StyleTab({ document, onChange }: { document: StorefrontDocument; onChange: (document: StorefrontDocument) => void }) {
  const { vendor } = useEditor();
  const { plans } = usePlans();
  const hexId = useId();
  const allowed = vendor.plan_limits?.storefront_themes ?? ['KARITE'];
  // Code en cours de saisie, gardé tant qu'il n'est pas une couleur complète.
  const [typing, setTyping] = useState<string | null>(null);
  const hex = typing ?? document.brand_color;
  const tokens = themeTokens(document.theme, document.brand_color);

  const chooseTheme = (theme: ThemeId) => {
    if (theme === document.theme) return;
    if (!allowed.includes(theme)) {
      const plan = plans.find((item) => item.limits.storefront_themes.includes(theme)) ?? null;
      openPlanPrompt({
        code: 'plan_limit',
        detail: `Le thème ${THEME_META[theme].name} est inclus${plan ? ` dans ${plan.name}` : ''}.`,
        kind: 'feature', key: 'storefront_themes', limit: null, used: null,
        required_plan: plan?.code ?? null, required_plan_name: plan?.name ?? null, required_plan_price_month: plan?.price_month ?? null,
      });
      return;
    }
    // Les associations de polices sont propres à chaque thème : on repart de la première.
    onChange({ ...document, theme, fonts: 1 });
  };
  const setColor = (color: string) => {
    if (!HEX.test(color)) return setTyping(color);
    setTyping(null);
    onChange({ ...document, brand_color: color.toUpperCase() });
  };

  return (
    <div className="space-y-8">
      <section aria-labelledby="style-theme">
        <h2 id="style-theme" className="mb-3 text-sm font-bold text-cockpit-on-surface">Thème</h2>
        <div className="grid grid-cols-3 gap-2.5">
          {THEMES.map((theme) => {
            const active = document.theme === theme;
            const locked = !allowed.includes(theme);
            return (
              <button
                key={theme}
                type="button"
                aria-pressed={active}
                onClick={() => chooseTheme(theme)}
                className={`overflow-hidden rounded-xl border text-left transition-colors focus-visible:outline-2 focus-visible:outline-cockpit-primary-container ${
                  active ? 'border-cockpit-primary-container ring-1 ring-cockpit-primary-container' : 'border-cockpit-outline-variant/40 hover:border-cockpit-primary-container/50'
                }`}
              >
                <ThemeThumb theme={theme} color={document.brand_color} />
                <span className="flex items-center gap-1 px-2 pt-2 text-sm font-semibold text-cockpit-on-surface">
                  {THEME_META[theme].name}
                  {active && <Check className="h-3.5 w-3.5 text-cockpit-primary-container" aria-label="Thème actuel" />}
                  {locked && !active && <Lock className="h-3.5 w-3.5 text-cockpit-on-surface-variant" aria-label="Non inclus dans votre offre" />}
                </span>
                <span className="block px-2 pb-2 text-[11px] leading-snug text-cockpit-on-surface-variant">{THEME_META[theme].tagline}</span>
              </button>
            );
          })}
        </div>
        {!allowed.includes(document.theme) && (
          <p className="mt-2 text-xs text-cockpit-on-surface-variant">
            Votre offre ne comprend plus ce thème : votre site s’affiche avec le thème {THEME_META[allowed[0] as ThemeId]?.name ?? 'Karité'}.
          </p>
        )}
      </section>

      <section aria-labelledby="style-color">
        <h2 id="style-color" className="mb-3 text-sm font-bold text-cockpit-on-surface">Couleur de la marque</h2>
        <div className="flex items-end gap-3">
          <input
            type="color"
            aria-label="Choisir une couleur"
            value={HEX.test(hex) ? hex : document.brand_color}
            onChange={(event) => setColor(event.target.value)}
            className="h-10 w-12 cursor-pointer rounded-lg border border-cockpit-outline-variant/50 bg-transparent p-1"
          />
          <div className="flex-1">
            <label htmlFor={hexId} className={cockpitLabelClass}>
              Code de la couleur
            </label>
            <input
              id={hexId}
              value={hex}
              maxLength={7}
              spellCheck={false}
              aria-invalid={!HEX.test(hex) || undefined}
              onChange={(event) => setColor(event.target.value.startsWith('#') ? event.target.value : `#${event.target.value}`)}
              className={`${cockpitInputClass} font-mono uppercase`}
            />
          </div>
        </div>
        {!HEX.test(hex) && <p className="mt-1 text-xs text-cockpit-error">Six chiffres ou lettres de A à F après le #, par exemple #9B0762.</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {SWATCHES.map((swatch) => (
            <button
              key={swatch.color}
              type="button"
              aria-label={swatch.name}
              aria-pressed={document.brand_color.toUpperCase() === swatch.color}
              title={swatch.name}
              onClick={() => setColor(swatch.color)}
              className="h-8 w-8 rounded-full ring-offset-2 ring-offset-cockpit-surface-lowest aria-pressed:ring-2 aria-pressed:ring-cockpit-on-surface"
              style={{ background: swatch.color }}
            />
          ))}
        </div>
        {tokens.linkAdjusted && (
          <p className="mt-3 rounded-lg bg-cockpit-surface-low px-3 py-2 text-xs leading-relaxed text-cockpit-on-surface-variant">
            {document.theme === 'THIOURAYE'
              ? `Votre couleur est sombre : Zayan l’éclaircit pour les liens et les boutons, afin qu’ils restent lisibles sur le fond sombre.`
              : `Votre couleur est claire : Zayan l’assombrit pour les liens, afin qu’ils restent lisibles.`}
          </p>
        )}
      </section>

      <section aria-labelledby="style-fonts">
        <h2 id="style-fonts" className="mb-3 text-sm font-bold text-cockpit-on-surface">Polices</h2>
        <div className="space-y-2" role="radiogroup" aria-labelledby="style-fonts">
          {([1, 2, 3] as FontIndex[]).map((index) => {
            const pair = FONT_PAIRS[document.theme][index];
            const { className, style } = fontPairStyle(document.theme, index);
            const active = document.fonts === index;
            return (
              <button
                key={index}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChange({ ...document, fonts: index })}
                className={`${className} block w-full rounded-xl border px-4 py-3 text-left focus-visible:outline-2 focus-visible:outline-cockpit-primary-container ${
                  active ? 'border-cockpit-primary-container ring-1 ring-cockpit-primary-container' : 'border-cockpit-outline-variant/40 hover:border-cockpit-primary-container/50'
                }`}
                style={style}
              >
                <span className="block truncate text-xl text-cockpit-on-surface" style={{ fontFamily: 'var(--font-heading)' }}>
                  {vendor.name}
                </span>
                <span className="mt-0.5 block text-sm text-cockpit-on-surface-variant" style={{ fontFamily: 'var(--font-body)' }}>
                  {pair.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
