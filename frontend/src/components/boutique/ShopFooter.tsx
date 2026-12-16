// Pied de page du site d'une boutique : son texte et ses réseaux sociaux
// (réglés dans « Mon site »), son menu, ses coordonnées et ses zones de
// livraison, puis la mention de Zayan. Composant
// serveur ; les liens vers les pages de la boutique passent par <ShopLink>,
// qui connaît l'adresse du site (sous-domaine ou /boutiques/{slug}).

import { Facebook, Ghost, Instagram, MessageCircle, Music2, Phone, Truck } from 'lucide-react';
import SiteLink from '@/src/components/storefront/SiteLink';
import { ShopLink } from './ShopSiteContext';
import type { Vendor } from '@/src/hooks/useVendor';
import { displayPhone, internationalPhone, whatsappUrl } from '@/src/lib/phone';
import { mainSiteUrl, ZAYAN_HOME_URL } from '@/src/lib/shopUrl';
import type { ResolvedPage } from '@/src/lib/storefront/types';

const SOCIALS = [
  { key: 'instagram', label: 'Instagram', Icon: Instagram },
  { key: 'tiktok', label: 'TikTok', Icon: Music2 },
  { key: 'facebook', label: 'Facebook', Icon: Facebook },
  { key: 'snapchat', label: 'Snapchat', Icon: Ghost },
] as const;

const ShopFooter = ({ vendor, site }: { vendor: Vendor; site: ResolvedPage['site'] }) => {
  const phone = internationalPhone(vendor.phone);
  const whatsapp = whatsappUrl(vendor.whatsapp_number);
  const zones = vendor.delivery_zones.map((z) => z.zone_name);
  const about = site.footer.text || vendor.description;
  const socials = SOCIALS.filter((social) => site.footer[social.key]);

  return (
    <footer className="border-t border-[var(--line)] bg-[var(--surface-alt)]">
      <div className="site-container grid gap-10 px-4 py-12 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <p className="font-heading text-lg font-bold text-foreground">{vendor.name}</p>
          {about && <p className="mt-3 line-clamp-4 max-w-sm whitespace-pre-line text-sm leading-relaxed text-body">{about}</p>}
          {socials.length > 0 && (
            <ul className="mt-5 flex gap-2" aria-label="Réseaux sociaux">
              {socials.map(({ key, label, Icon }) => (
                <li key={key}>
                  <a
                    href={site.footer[key]}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${vendor.name} sur ${label}`}
                    className="grid h-11 w-11 place-items-center rounded-full border border-[var(--line)] text-foreground transition-colors hover:text-primary"
                  >
                    <Icon className="h-5 w-5" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <nav aria-label="Pages de la boutique (pied de page)">
          <p className="text-sm font-bold uppercase tracking-wide text-foreground">Navigation</p>
          <ul className="mt-3 space-y-0.5 text-sm">
            {site.menu.map((item) => (
              <li key={`${item.label}-${item.link.kind}-${item.link.value}`}>
                <SiteLink link={item.link} className="inline-flex min-h-8 items-center text-body transition-colors hover:text-primary">
                  {item.label}
                </SiteLink>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-foreground">Nous contacter</p>
          <ul className="mt-3 space-y-0.5 text-sm text-body">
            {phone && (
              <li>
                <a href={`tel:${phone}`} className="inline-flex min-h-8 items-center gap-2 transition-colors hover:text-primary">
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
                  className="inline-flex min-h-8 items-center gap-2 transition-colors hover:text-primary"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" />
                  WhatsApp
                </a>
              </li>
            )}
            {zones.length > 0 && (
              <li className="flex gap-2 py-1.5">
                <Truck className="mt-0.5 h-4 w-4 shrink-0" />
                <span>Livraison : {zones.join(', ')}</span>
              </li>
            )}
            <li>
              <ShopLink href="/contact" className="inline-flex min-h-8 items-center font-semibold text-foreground underline underline-offset-4 hover:text-primary">
                Toutes nos coordonnées
              </ShopLink>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[var(--line)]">
        <div className="site-container flex flex-col gap-2 px-4 py-5 text-xs text-body sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {vendor.name}
          </p>
          <p>
            Boutique propulsée par{' '}
            <a href={ZAYAN_HOME_URL} className="inline-flex min-h-6 items-center font-semibold text-foreground hover:text-primary">
              Zayan
            </a>
            {' · '}
            <a href={mainSiteUrl('/mentions-legales')} className="inline-flex min-h-6 items-center hover:text-primary">
              Mentions légales
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
};

export default ShopFooter;
