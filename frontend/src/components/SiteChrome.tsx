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
const STANDALONE_PREFIXES = ['/gestion', '/connexion', '/connexion-employe', '/devenir-vendeur', '/presentation'];
// Only the vendor space (app/vendeur) has the new Merchant Cockpit design
// system — /gestion (Zayan staff admin) hasn't been redesigned yet, so it
// stays on the storefront's look even though it also skips the public
// Header/Footer above.

const SiteChrome = ({ children }: { children: React.ReactNode }) => {
  const pathname = usePathname();
  const segments = useSelectedLayoutSegments();
  // Le site d'une boutique (app/boutiques/[slug]/…) et l'espace des
  // établissements (app/vendeur/…) ont leur propre présentation. Reconnus par
  // les segments de la route : sur leur sous-domaine, l'adresse vue est « / »,
  // « /contact » ou « /caisse ».
  const isShopSite = isShopSiteRoute(segments);
  const isCockpit = segments[0] === 'vendeur';
  // La présentation aussi : à la racine, son adresse vue est « / ».
  const isPresentation = segments[0] === 'presentation';
  const isStandalone =
    isShopSite || isCockpit || isPresentation || STANDALONE_PREFIXES.some((prefix) => pathname === prefix || pathname?.startsWith(`${prefix}/`));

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
