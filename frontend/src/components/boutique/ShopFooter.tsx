// Pied de page du site d'une boutique : sa présentation, ses pages, ses
// coordonnées et ses zones de livraison, puis la mention de Zayan. Composant
// serveur ; les liens vers les pages de la boutique passent par <ShopLink>,
// qui connaît l'adresse du site (sous-domaine ou /boutiques/{slug}).

import { MessageCircle, Phone, Truck } from 'lucide-react';
import { ShopLink } from './ShopSiteContext';
import type { Vendor } from '@/src/hooks/useVendor';
import { displayPhone, internationalPhone, whatsappUrl } from '@/src/lib/phone';
import { SHOP_PAGES, mainSiteUrl } from '@/src/lib/shopUrl';

const ShopFooter = ({ vendor }: { vendor: Vendor }) => {
  const phone = internationalPhone(vendor.phone);
  const whatsapp = whatsappUrl(vendor.whatsapp_number);
  const zones = vendor.delivery_zones.map((z) => z.zone_name);
  const about = vendor.storefront_subheadline || vendor.description;

  return (
    <footer className="border-t border-[#eee] bg-[#f8f8f8]">
      <div className="site-container grid gap-10 px-4 py-12 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <p className="text-lg font-bold text-foreground">{vendor.name}</p>
          {about && <p className="mt-3 line-clamp-4 max-w-sm text-sm leading-relaxed text-body">{about}</p>}
        </div>

        <nav aria-label="Pages de la boutique (pied de page)">
          <p className="text-sm font-bold uppercase tracking-wide text-foreground">Navigation</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            {SHOP_PAGES.map((page) => (
              <li key={page.path}>
                <ShopLink href={page.path} className="text-body transition-colors hover:text-primary">
                  {page.label}
                </ShopLink>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-foreground">Nous contacter</p>
          <ul className="mt-4 space-y-2.5 text-sm text-body">
            {phone && (
              <li>
                <a href={`tel:${phone}`} className="inline-flex items-center gap-2 transition-colors hover:text-primary">
                  <Phone className="h-4 w-4 shrink-0" />
                  {displayPhone(vendor.phone)}
                </a>
              </li>
            )}
            {whatsapp && (
              <li>
                <a
                  href={whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 transition-colors hover:text-primary"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" />
                  WhatsApp
                </a>
              </li>
            )}
            {zones.length > 0 && (
              <li className="flex gap-2">
                <Truck className="mt-0.5 h-4 w-4 shrink-0" />
                <span>Livraison : {zones.join(', ')}</span>
              </li>
            )}
            <li>
              <ShopLink href="/contact" className="font-semibold text-foreground underline underline-offset-4 hover:text-primary">
                Toutes nos coordonnées
              </ShopLink>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[#e5e5e5]">
        <div className="site-container flex flex-col gap-2 px-4 py-5 text-xs text-body sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {vendor.name}
          </p>
          <p>
            Boutique propulsée par{' '}
            <a href={mainSiteUrl('/')} className="font-semibold text-foreground hover:text-primary">
              Zayan
            </a>
            {' · '}
            <a href={mainSiteUrl('/mentions-legales')} className="hover:text-primary">
              Mentions légales
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
};

export default ShopFooter;
