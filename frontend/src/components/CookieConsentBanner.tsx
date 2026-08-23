'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

const STORAGE_KEY = 'zayan-cookie-consent';

const CookieConsentBanner = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Client-only reveal (localStorage isn't available during SSR) — must run post-mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!localStorage.getItem(STORAGE_KEY)) setVisible(true);
  }, []);

  const accept = () => {
    localStorage.setItem(STORAGE_KEY, 'accepted');
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div className="fixed bottom-4 right-4 z-40 max-w-sm bg-white rounded-lg shadow-xl border border-[#eee] p-5">
      <h3 className="text-sm font-bold text-foreground mb-2">Nous respectons votre vie privée</h3>
      <p className="text-xs text-body mb-4">
        Afin de vous offrir une expérience d&apos;achat personnalisée, notre site utilise des cookies. En continuant
        à utiliser ce site, vous acceptez notre{' '}
        <Link href="/mentions-legales" className="text-primary underline">politique de cookies</Link>.
      </p>
      <button
        onClick={accept}
        className="w-full bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold py-2.5 rounded-md"
      >
        Accepter les cookies
      </button>
    </div>
  );
};

export default CookieConsentBanner;
