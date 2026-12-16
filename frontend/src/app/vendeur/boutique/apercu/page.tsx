'use client';
// Aperçu en direct de l'éditeur « Mon site », affiché dans un cadre
// (iframe) de l'éditeur. Il reçoit le brouillon par message, le fait
// résoudre par le serveur (POST /storefront/preview/, 300 ms après le
// dernier changement) et l'affiche comme le site public. Un clic sur une
// section la choisit dans l'éditeur ; les liens ne mènent nulle part.

import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import ShopFooter from '@/src/components/boutique/ShopFooter';
import ShopHeader from '@/src/components/boutique/ShopHeader';
import TabBar from '@/src/components/boutique/TabBar';
import { ShopSiteProvider } from '@/src/components/boutique/ShopSiteContext';
import AnnouncementBar from '@/src/components/storefront/AnnouncementBar';
import { ShopNameProvider } from '@/src/components/storefront/ShopName';
import StorefrontPageView from '@/src/components/storefront/StorefrontPageView';
import ThemeRoot from '@/src/components/storefront/ThemeRoot';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorCategoriesTree } from '@/src/hooks/useVendorCategoriesTree';
import { apiClient } from '@/src/lib/apiClient';
import { displayPhone, internationalPhone, whatsappUrl } from '@/src/lib/phone';
import {
  PREVIEW_MESSAGE, READY_MESSAGE, SELECT_MESSAGE, messageOfType, type PreviewMessage,
} from '@/src/lib/storefront/messages';
import { menuFamilies } from '@/src/lib/storefront/shopCategories';
import { THEME_META } from '@/src/lib/storefront/themes';
import type { ResolvedPage, StorefrontDocument } from '@/src/lib/storefront/types';
import { hasRealImage } from '@/src/lib/utils';

const RESOLVE_DELAY = 300;

function toParent(message: object) {
  if (window.parent !== window) window.parent.postMessage(message, window.location.origin);
}

/** Dans l'aperçu, rien ne quitte la page : liens et boutons sont inertes. */
function blockNavigation(event: MouseEvent) {
  if ((event.target as Element).closest('a, button')) {
    event.preventDefault();
    event.stopPropagation();
  }
}

export default function StorefrontPreviewPage() {
  const { vendor } = useVendor();
  // Mêmes catégories que le site public : le menu « Boutique » s'ouvre au survol.
  const { availableCategories } = useVendorCategoriesTree(vendor?.slug ?? null);
  const [page, setPage] = useState<ResolvedPage | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(0);
  const vendorId = vendor?.id;

  const resolve = useCallback(
    (document: StorefrontDocument) => {
      if (!vendorId) return;
      const ticket = ++latest.current;
      apiClient
        .post<ResolvedPage>('/storefront/preview/', { vendor: vendorId, document })
        // Une réponse plus ancienne que la dernière demande est ignorée.
        .then((resolved) => ticket === latest.current && setPage(resolved))
        // Brouillon refusé (réglage à corriger) : l'aperçu garde le dernier état valide.
        .catch(() => undefined);
    },
    [vendorId],
  );

  useEffect(() => {
    if (!vendorId) return;
    const onMessage = (event: MessageEvent) => {
      const message = messageOfType<PreviewMessage>(event, PREVIEW_MESSAGE);
      if (!message) return;
      setSelectedId(message.selectedId);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => resolve(message.document), RESOLVE_DELAY);
    };
    window.addEventListener('message', onMessage);
    toParent({ type: READY_MESSAGE });
    return () => {
      window.removeEventListener('message', onMessage);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [vendorId, resolve]);

  // La section choisie dans l'éditeur vient se placer en haut de l'aperçu.
  useEffect(() => {
    if (!selectedId) return;
    const section = document.querySelector(`[data-section-id="${CSS.escape(selectedId)}"]`);
    if (!section) return;
    // Sous l'en-tête du site, qui reste collé en haut.
    const header = document.querySelector('header')?.getBoundingClientRect().height ?? 0;
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY - header, behavior });
  }, [selectedId, page]);

  if (!vendor || !page) {
    return <div className="min-h-screen bg-white" aria-busy="true" />;
  }

  const phone = internationalPhone(vendor.phone);
  const whatsappHref = whatsappUrl(vendor.whatsapp_number);
  return (
    <ShopSiteProvider slug={vendor.slug} onSubdomain={false} whatsappHref={whatsappHref}>
      <ShopNameProvider name={vendor.name}>
        <ThemeRoot page={page} className="flex min-h-screen flex-col">
          <div onClickCapture={blockNavigation} className="contents">
            <AnnouncementBar announcement={page.site.announcement} />
            <ShopHeader
              name={vendor.name}
              logo={hasRealImage(vendor.logo) ? vendor.logo : null}
              phone={phone ? { label: displayPhone(vendor.phone), href: `tel:${phone}` } : null}
              whatsappHref={whatsappHref}
              variant={THEME_META[page.theme].header}
              menu={page.site.menu}
              categories={menuFamilies(availableCategories)}
            />
          </div>
          <main className="flex-1">
            <StorefrontPageView
              page={page}
              selectedId={selectedId ?? undefined}
              onSelect={(sectionId) => toParent({ type: SELECT_MESSAGE, sectionId })}
            />
          </main>
          <div onClickCapture={blockNavigation} className="contents">
            <ShopFooter vendor={vendor} site={page.site} />
            {THEME_META[page.theme].header === 'app' && <TabBar />}
          </div>
        </ThemeRoot>
      </ShopNameProvider>
    </ShopSiteProvider>
  );
}
