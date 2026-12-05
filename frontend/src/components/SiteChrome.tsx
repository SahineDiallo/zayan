'use client';

import { useEffect } from 'react';
import { usePathname, useSelectedLayoutSegments } from 'next/navigation';
import CookieConsentBanner from './CookieConsentBanner';
import ExitIntentPopup from './ExitIntentPopup';
import Footer from './Footer';
import Header from './Header';
import { isShopSiteRoute } from '@/src/lib/shopUrl';

// The vendor dashboard (Merchant Cockpit) and the Zayan staff admin console
// are standalone apps with their own shell (sidebar + topbar, no storefront
// nav or footer) — they should never feel like they're embedded inside the
// public marketplace. /connexion and /devenir-vendeur are also standalone:
// a focused sign-in/onboarding flow reads as more professional and less
// distracting without the marketplace's search bar, category nav and
// footer around it. Every other route keeps the normal storefront chrome.
const STANDALONE_PREFIXES = ['/vendeur', '/gestion', '/connexion', '/connexion-employe', '/devenir-vendeur'];
// Only /vendeur has the new Merchant Cockpit design system — /gestion (Zayan
// staff admin) hasn't been redesigned yet, so it stays on the storefront's
// look even though it also skips the public Header/Footer above.
const COCKPIT_PREFIX = '/vendeur';

const SiteChrome = ({ children }: { children: React.ReactNode }) => {
  const pathname = usePathname();
  // Le site d'une boutique (app/boutiques/[slug]/…) a son propre en-tête et
  // son propre pied de page. Reconnu par les segments de la route : sur son
  // sous-domaine, l'adresse vue est « / » ou « /contact ».
  const isShopSite = isShopSiteRoute(useSelectedLayoutSegments());
  const isStandalone =
    isShopSite || STANDALONE_PREFIXES.some((prefix) => pathname === prefix || pathname?.startsWith(`${prefix}/`));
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
