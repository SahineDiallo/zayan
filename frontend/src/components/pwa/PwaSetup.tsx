'use client';

import { useEffect } from 'react';
import { PWA_MANIFEST_PATH, PWA_SCOPE, PWA_THEME_COLOR } from '@/src/lib/pwa';

/**
 * Rend l'espace boutique installable : manifeste, couleur et icône
 * (React les place dans <head>), puis service worker en production.
 * Rendu par le layout de l'espace seul : ni la marketplace ni les sites
 * des boutiques ne proposent d'installer Zayan.
 */
export default function PwaSetup() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: PWA_SCOPE }).catch(() => {
      // Sans service worker, l'espace marche comme un site ordinaire.
    });
  }, []);

  return (
    <>
      <link rel="manifest" href={PWA_MANIFEST_PATH} />
      <meta name="theme-color" content={PWA_THEME_COLOR} />
      <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
      <meta name="apple-mobile-web-app-title" content="Zayan" />
      <meta name="mobile-web-app-capable" content="yes" />
    </>
  );
}
