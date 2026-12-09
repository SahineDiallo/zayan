// app/boutiques/[slug]/a-propos/page.tsx
//
// Page À propos du site d'une boutique : sa présentation (accroche et
// description saisies par le marchand), sa bannière, ses zones de livraison
// et les avis de ses clientes.

import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { Star, Truck } from 'lucide-react';
import { ShopLink } from '@/src/components/boutique/ShopSiteContext';
import { formatFcfa, loadShop, shopDescription, shopPageMetadata } from '@/src/lib/shopSite';
import { hasRealImage } from '@/src/lib/utils';

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  return shopPageMetadata(slug, {
    path: '/a-propos',
    title: 'À propos',
    description: (vendor) => vendor.description || shopDescription(vendor),
  });
}

export default async function ShopAboutPage({ params }: PageProps) {
  const { slug } = await params;
  const vendor = await loadShop(slug);
  if (!vendor) notFound();

  const lead = vendor.storefront_subheadline || vendor.storefront_headline;
  // Paragraphes séparés par une ligne vide dans la description.
  const paragraphs = vendor.description
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  // Bannière seulement : le logo, petit, est déjà à côté du titre.
  const banner = [vendor.banner, vendor.banners[0]?.image].find(hasRealImage);
  const logo = hasRealImage(vendor.logo) ? vendor.logo : null;

  return (
    <div className="site-container px-4 py-10 md:py-16">
      <header className="flex max-w-3xl items-start gap-5">
        {logo && (
          <span className="relative mt-1 hidden h-16 w-16 shrink-0 overflow-hidden rounded-full border border-[var(--line,#eee)] bg-[var(--surface-alt,#f8f8f8)] sm:block">
            <Image src={logo} alt="" fill sizes="64px" className="object-cover" />
          </span>
        )}
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-primary">À propos</p>
          <h1 className="mt-2 text-3xl font-bold text-foreground md:text-5xl">{vendor.name}</h1>
          {lead && <p className="mt-4 text-base text-body md:text-lg">{lead}</p>}
        </div>
      </header>

      {banner && (
        <div className="relative mt-10 h-[220px] overflow-hidden rounded-[5px] bg-[var(--surface-alt,#f8f8f8)] md:h-[360px]">
          <Image src={banner} alt="" fill sizes="(max-width: 1430px) 100vw, 1430px" className="object-cover" priority />
        </div>
      )}

      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_340px]">
        <div className="max-w-3xl space-y-4 text-base leading-relaxed text-body">
          {paragraphs.length > 0 ? (
            paragraphs.map((paragraph, i) => (
              <p key={i} className="whitespace-pre-line">
                {paragraph}
              </p>
            ))
          ) : (
            <p>
              {vendor.name} présente ses produits sur Zayan, la marketplace de cosmétiques du Sénégal. Découvrez-les sur
              la page Boutique.
            </p>
          )}
        </div>

        <aside className="space-y-6">
          {vendor.delivery_zones.length > 0 && (
            <div className="rounded-[5px] border border-[var(--line,#eee)] p-5">
              <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
                <Truck className="h-4 w-4" />
                Livraison
              </h2>
              <ul className="mt-3 space-y-2 text-sm text-body">
                {vendor.delivery_zones.map((zone) => (
                  <li key={zone.id} className="flex justify-between gap-4">
                    <span>{zone.zone_name}</span>
                    <span className="font-semibold text-foreground">{formatFcfa(zone.fee, 'Gratuite')}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="rounded-[5px] bg-[var(--surface-alt,#f8f8f8)] p-5">
            <h2 className="text-base font-bold text-foreground">Une question ?</h2>
            <p className="mt-2 text-sm text-body">Contactez directement la boutique.</p>
            <ShopLink
              href="/contact"
              className="mt-4 inline-block rounded-md bg-action px-5 py-2.5 text-sm font-semibold text-on-action transition-colors hover:bg-action-dark"
            >
              Nous contacter
            </ShopLink>
          </div>
        </aside>
      </div>

      {vendor.testimonials.length > 0 && (
        <section aria-labelledby="avis" className="mt-14 border-t border-[var(--line,#eee)] pt-10 md:mt-20 md:pt-14">
          <h2 id="avis" className="text-2xl font-bold text-foreground md:text-3xl">
            Avis de nos clientes
          </h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {vendor.testimonials.map((testimonial) => (
              <figure key={testimonial.id} className="rounded-[5px] border border-[var(--line,#eee)] p-5">
                <div className="mb-3 flex gap-0.5" role="img" aria-label={`${testimonial.rating} sur 5`}>
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      aria-hidden
                      className={`h-3.5 w-3.5 ${i < testimonial.rating ? 'fill-amber-400 text-amber-400' : 'text-[var(--line,#e0e0e0)]'}`}
                    />
                  ))}
                </div>
                <blockquote className="text-sm leading-relaxed text-body">&ldquo;{testimonial.quote}&rdquo;</blockquote>
                <figcaption className="mt-3 text-sm font-semibold text-foreground">{testimonial.author_name}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
