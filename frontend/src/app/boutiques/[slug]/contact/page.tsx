// app/boutiques/[slug]/contact/page.tsx
//
// Page Contact du site d'une boutique : son WhatsApp (avec un premier message
// déjà écrit), son téléphone et ses zones de livraison. Pas d'adresse
// e-mail : elle ne fait pas partie des informations publiques de la boutique
// (VendorPublicSerializer côté Django).

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MessageCircle, Phone, Truck } from 'lucide-react';
import { ShopLink } from '@/src/components/boutique/ShopSiteContext';
import { displayPhone, internationalPhone, whatsappUrl } from '@/src/lib/phone';
import { formatFcfa, loadShop, shopPageMetadata } from '@/src/lib/shopSite';
import { mainSiteUrl } from '@/src/lib/shopUrl';

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  return shopPageMetadata(slug, {
    path: '/contact',
    title: 'Contact',
    description: (vendor) => {
      const ways = [vendor.whatsapp_number && 'WhatsApp', vendor.phone && 'téléphone'].filter(Boolean);
      return ways.length
        ? `Contacter ${vendor.name} par ${ways.join(' ou ')} : questions sur un produit, une commande ou la livraison.`
        : `Contacter ${vendor.name} : questions sur un produit, une commande ou la livraison.`;
    },
  });
}

const cardClass = 'flex flex-col rounded-[5px] border border-[var(--line,#eee)] p-6';
const titleClass = 'flex items-center gap-2 text-lg font-bold text-foreground';
const buttonClass =
  'mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-5 text-sm font-semibold transition-colors';

export default async function ShopContactPage({ params }: PageProps) {
  const { slug } = await params;
  const vendor = await loadShop(slug);
  if (!vendor) notFound();

  const phone = internationalPhone(vendor.phone);
  const whatsapp = whatsappUrl(vendor.whatsapp_number, `Bonjour ${vendor.name}, je vous écris depuis votre boutique en ligne.`);
  const zones = vendor.delivery_zones;

  return (
    <div className="site-container px-4 py-10 md:py-16">
      <header className="max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-widest text-primary">Contact</p>
        <h1 className="mt-2 text-3xl font-bold text-foreground md:text-5xl">Contacter {vendor.name}</h1>
        <p className="mt-4 text-base text-body md:text-lg">
          Une question sur un produit, une commande ou une livraison ? Écrivez ou appelez directement la boutique.
        </p>
      </header>

      {phone || whatsapp || zones.length > 0 ? (
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {whatsapp && (
            <section className={cardClass}>
              <h2 className={titleClass}>
                <MessageCircle className="h-5 w-5 text-primary" />
                WhatsApp
              </h2>
              <p className="mt-2 flex-1 text-sm text-body">Écrivez à la boutique, elle vous répond sur WhatsApp.</p>
              <a
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className={`${buttonClass} bg-action text-on-action hover:bg-action-dark`}
              >
                Écrire sur WhatsApp
              </a>
            </section>
          )}
          {phone && (
            <section className={cardClass}>
              <h2 className={titleClass}>
                <Phone className="h-5 w-5 text-primary" />
                Téléphone
              </h2>
              <p className="mt-2 flex-1 text-sm text-body">{displayPhone(vendor.phone)}</p>
              <a href={`tel:${phone}`} className={`${buttonClass} border border-[var(--line,#e0e0e0)] text-foreground hover:border-foreground`}>
                Appeler
              </a>
            </section>
          )}
          {zones.length > 0 && (
            <section className={cardClass}>
              <h2 className={titleClass}>
                <Truck className="h-5 w-5 text-primary" />
                Livraison
              </h2>
              <ul className="mt-3 space-y-2 text-sm text-body">
                {zones.map((zone) => (
                  <li key={zone.id} className="flex justify-between gap-4">
                    <span>{zone.zone_name}</span>
                    <span className="font-semibold text-foreground">{formatFcfa(zone.fee, 'Gratuite')}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      ) : (
        <p className="mt-10 max-w-2xl rounded-[5px] bg-[var(--surface-alt,#f8f8f8)] p-6 text-sm text-body">
          Cette boutique n&apos;a pas encore indiqué de coordonnées. Pour toute question,{' '}
          <a href={mainSiteUrl('/contact')} className="font-semibold text-foreground underline underline-offset-4">
            contactez Zayan
          </a>
          .
        </p>
      )}

      <p className="mt-12 text-sm text-body">
        Envie de découvrir ses produits ?{' '}
        <ShopLink href="/boutique" className="font-semibold text-foreground underline underline-offset-4 hover:text-primary">
          Voir la boutique
        </ShopLink>
      </p>
    </div>
  );
}
