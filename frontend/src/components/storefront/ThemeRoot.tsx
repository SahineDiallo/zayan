// Racine du site d'une boutique : pose les couleurs calculées, les polices
// et les arrondis du thème, et redéfinit dans son sous-arbre les variables
// de globals.css, pour que les pages partagées avec la marketplace (Boutique,
// fiche produit, panier, commande) prennent le thème sans être réécrites.

import type { CSSProperties, ReactNode } from 'react';
import { fontPairStyle } from '@/src/lib/storefront/fonts';
import { THEME_META } from '@/src/lib/storefront/themes';
import { themeTokens, tokensToStyle } from '@/src/lib/storefront/tokens';
import type { ResolvedPage } from '@/src/lib/storefront/types';

export function themeStyle(page: Pick<ResolvedPage, 'theme' | 'brand_color' | 'fonts'>) {
  const meta = THEME_META[page.theme];
  const fonts = fontPairStyle(page.theme, page.fonts);
  const style = {
    ...tokensToStyle(themeTokens(page.theme, page.brand_color)),
    ...fonts.style,
    '--radius-card': meta.radii.card,
    '--radius-button': meta.radii.button,
    '--radius-media': meta.radii.media,
    // Variables de globals.css reprises par le thème.
    '--color-brand-primary': 'var(--link)',
    '--color-brand-primary-dark': 'color-mix(in srgb, var(--link) 80%, black)',
    '--foreground': 'var(--ink)',
    '--color-body-text': 'var(--ink-muted)',
    '--background': 'var(--surface)',
    // Boutons pleins des pages partagées (panier, commande, fiche produit) :
    // couleur de la marque et son texte, comme les boutons de l'accueil.
    '--action': 'var(--brand)',
    '--action-dark': 'color-mix(in srgb, var(--brand) 90%, var(--ink))',
    '--on-action': 'var(--on-brand)',
    '--font-geist-sans': 'var(--font-body)',
  } as CSSProperties;
  return { className: `shop-theme ${fonts.className}`, style };
}

export default function ThemeRoot({
  page,
  className = '',
  children,
}: {
  page: Pick<ResolvedPage, 'theme' | 'brand_color' | 'fonts'>;
  className?: string;
  children: ReactNode;
}) {
  const { className: themeClass, style } = themeStyle(page);
  return (
    <div data-theme={page.theme} className={`${themeClass} ${className}`} style={style}>
      {children}
    </div>
  );
}
