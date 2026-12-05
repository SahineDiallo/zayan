// Aperçu de la page de présentation quand on la partage (WhatsApp, Facebook…).

import { ImageResponse } from 'next/og';

export const alt = 'Zayan, le logiciel des boutiques de beauté au Sénégal';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 80px',
          color: 'white',
          background: 'linear-gradient(135deg, #24061A 0%, #5B0A3E 55%, #9B0762 100%)',
        }}
      >
        <div style={{ display: 'flex', fontSize: 40, fontWeight: 800, letterSpacing: 12 }}>ZAYAN</div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 74, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2, maxWidth: 980 }}>
            Votre boutique de beauté, en ligne et en caisse.
          </div>
          <div style={{ display: 'flex', marginTop: 28, fontSize: 30, color: 'rgba(255,255,255,0.8)' }}>
            Site · Caisse · Stock · Assistant WhatsApp
          </div>
        </div>
      </div>
    ),
    size,
  );
}
