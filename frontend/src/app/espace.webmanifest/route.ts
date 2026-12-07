import { PWA_SCOPE, PWA_THEME_COLOR } from '@/src/lib/pwa';

// Manifeste de l'espace boutique, lié par l'espace seul (components/pwa/PwaSetup) :
// app/manifest.ts le lierait à toutes les pages, marketplace et sites des boutiques compris.
export const dynamic = 'force-static';

export function GET() {
  const manifest = {
    name: 'Zayan — Espace boutique',
    short_name: 'Zayan',
    description: 'Gérez votre boutique Zayan : commandes, caisse, produits et site.',
    lang: 'fr',
    id: PWA_SCOPE,
    start_url: PWA_SCOPE,
    scope: PWA_SCOPE,
    display: 'standalone',
    theme_color: PWA_THEME_COLOR,
    background_color: '#FFFFFF',
    icons: [
      { src: '/icons/espace-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/espace-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/espace-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: { 'Content-Type': 'application/manifest+json; charset=utf-8' },
  });
}
