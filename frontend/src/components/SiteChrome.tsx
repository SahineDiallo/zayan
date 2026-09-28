'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import CookieConsentBanner from './CookieConsentBanner';
import ExitIntentPopup from './ExitIntentPopup';
import Footer from './Footer';
import Header from './Header';

// The vendor dashboard (Merchant Cockpit) and the Zayan staff admin console
// are standalone apps with their own shell (sidebar + topbar, no storefront
// nav or footer) — they should never feel like they're embedded inside the
// public marketplace. Every other route, including /devenir-vendeur and
// /connexion, keeps the normal storefront chrome (Header/Footer via
// PageHeader) — the marketing landing page itself now lives at
// marchands.zayan-sn.com, a separate static site outside this app.
const STANDALONE_PREFIXES = ['/vendeur', '/gestion'];
// Only /vendeur has the new Merchant Cockpit design system — /gestion (Zayan
// staff admin) hasn't been redesigned yet, so it stays on the storefront's
// look even though it also skips the public Header/Footer above.
const COCKPIT_PREFIX = '/vendeur';

const SiteChrome = ({ children }: { children: React.ReactNode }) => {
  const pathname = usePathname();
  const isStandalone = STANDALONE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname?.startsWith(`${prefix}/`)
  );
  const isCockpit = pathname === COCKPIT_PREFIX || pathname?.startsWith(`${COCKPIT_PREFIX}/`);

  // Radix portals (Select popovers, Sheet/Dialog overlays) render as direct
  // children of <body>, outside any wrapper div — so a `cockpit` class on a
  // page's own root wrapper never reaches them. Toggling it on <body> itself
  // means every portalled popup on a /vendeur page inherits the cockpit
  // design tokens (see the `.cockpit` rule in globals.css) automatically,
  // without hand-patching each Select/Sheet usage.
  useEffect(() => {
    document.body.classList.toggle('cockpit', Boolean(isCockpit));
    return () => document.body.classList.remove('cockpit');
  }, [isCockpit]);

  if (isStandalone) return <>{children}</>;

  return (
    <>
      <Header />
      <main className="min-h-screen">{children}</main>
      <Footer />
      <CookieConsentBanner />
      <ExitIntentPopup />
    </>
  );
};

export default SiteChrome;
