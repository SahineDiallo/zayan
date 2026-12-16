// app/boutiques/[slug]/layout.tsx
//
// Site d'une boutique : son en-tête, ses pages, son pied de page, sans
// l'en-tête ni le pied de page de la marketplace (SiteChrome.tsx). Servi sur
// le sous-domaine de la boutique (awa.zayan-sn.com/contact, réécrit par
// proxy.ts vers /boutiques/awa/contact), ou sur le site principal
// (/boutiques/awa/contact) quand les sous-domaines sont coupés ou que le
// slug ne peut pas en être un. Les liens entre les pages suivent l'adresse
// d'arrivée (ShopSiteContext).

import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import ShopFooter from '@/src/components/boutique/ShopFooter';
import ShopHeader from '@/src/components/boutique/ShopHeader';
import TabBar from '@/src/components/boutique/TabBar';
import { ShopSiteProvider } from '@/src/components/boutique/ShopSiteContext';
import AnnouncementBar from '@/src/components/storefront/AnnouncementBar';
import ThemeRoot from '@/src/components/storefront/ThemeRoot';
import { defaultResolvedSite } from '@/src/lib/storefront/defaults';
import { loadShopCategories, loadStorefront } from '@/src/lib/storefront/load';
import { menuFamilies } from '@/src/lib/storefront/shopCategories';
import { THEME_META } from '@/src/lib/storefront/themes';
import { displayPhone, internationalPhone, whatsappUrl } from '@/src/lib/phone';
import { loadShop } from '@/src/lib/shopSite';
import { SHOP_HOST_HEADER } from '@/src/lib/shopUrl';
import { hasRealImage } from '@/src/lib/utils';

type LayoutProps = { children: React.ReactNode; params: Promise<{ slug: string }> };

// Titre par défaut des pages qui n'en donnent pas (page introuvable) ; les
// autres donnent leurs métadonnées complètes (lib/shopSite.ts).
export async function generateMetadata({ params }: Omit<LayoutProps, 'children'>): Promise<Metadata> {
  const { slug } = await params;
  const vendor = await loadShop(slug);
  if (!vendor) return { title: 'Boutique introuvable | Zayan', robots: { index: false } };
  return { title: { default: vendor.name, template: `%s | ${vendor.name}` } };
}

export default async function ShopSiteLayout({ children, params }: LayoutProps) {
  const { slug } = await params;
  const [vendor, requestHeaders, storefront, categoryTree] = await Promise.all([
    loadShop(slug),
    headers(),
    loadStorefront(slug),
    loadShopCategories(slug),
  ]);
  if (!vendor) notFound();

  const onSubdomain = requestHeaders.get(SHOP_HOST_HEADER) === vendor.slug;
  const phone = internationalPhone(vendor.phone);
  const whatsappHref = whatsappUrl(vendor.whatsapp_number, `Bonjour ${vendor.name}, je vous écris depuis votre boutique en ligne.`);
  // API momentanément injoignable : le site garde son contenu, dans le thème par défaut.
  const page = storefront ?? { theme: 'KARITE' as const, brand_color: '#9B0762', fonts: 1 as const, site: defaultResolvedSite };

  return (
    <ShopSiteProvider slug={vendor.slug} onSubdomain={onSubdomain} whatsappHref={whatsappHref}>
      <ThemeRoot page={page} className="flex min-h-screen flex-col">
        <a
          href="#contenu"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-md focus:bg-[var(--surface)] focus:px-4 focus:py-2 focus:shadow-lg"
        >
          Aller au contenu
        </a>
        <AnnouncementBar announcement={page.site.announcement} />
        <ShopHeader
          name={vendor.name}
          logo={hasRealImage(vendor.logo) ? vendor.logo : null}
          phone={phone ? { label: displayPhone(vendor.phone), href: `tel:${phone}` } : null}
          whatsappHref={whatsappHref}
          variant={THEME_META[page.theme].header}
          menu={page.site.menu}
          categories={menuFamilies(categoryTree ?? [])}
        />
        <main id="contenu" className="flex-1">
          {children}
        </main>
        <ShopFooter vendor={vendor} site={page.site} />
        {THEME_META[page.theme].header === 'app' && <TabBar />}
      </ThemeRoot>
    </ShopSiteProvider>
  );
}
