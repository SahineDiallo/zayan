// « Pensé pour les boutiques du Sénégal » : ce qui rassure un commerçant avant
// de s'inscrire, en faits vérifiables seulement :
// - paiements : PosPaymentMethod à la caisse, Wave ou livraison en ligne
//   (PaymentTrustBadges) ;
// - offres en FCFA, offre gratuite et emplacements de stock selon l'offre
//   (vendors/plans.py) ;
// - numéros de lib/presentation, application installable (module « application »).
// Puis une vraie boutique faite avec Zayan et, s'il y en a, les témoignages de
// lib/accueil/config (la liste vide cache leur partie).

import { ArrowUpRight, Banknote, MessageCircle, Smartphone, Warehouse, Wallet } from 'lucide-react';
import PhoneShot, { THEME_SHOT } from '@/src/components/presentation/PhoneShot';
import { DEMO_SHOP_SLUG, TESTIMONIALS } from '@/src/lib/accueil/config';
import { SECTION_IDS, SUPPORT_PHONE_LABEL, ZAYAN_WHATSAPP_LABEL } from '@/src/lib/presentation';
import { shopHostLabel, shopUrl } from '@/src/lib/shopUrl';

const FACTS = [
  {
    icon: Wallet,
    title: 'Les paiements de vos clients',
    text: 'En boutique : espèces, Wave ou Orange Money. En ligne : Wave ou paiement à la livraison.',
  },
  {
    icon: Banknote,
    title: 'Des prix en francs CFA',
    text: 'Commencez gratuitement, puis passez à une offre mensuelle quand votre boutique grandit.',
  },
  {
    icon: MessageCircle,
    title: 'Une équipe qui répond',
    text: `Sur WhatsApp au ${ZAYAN_WHATSAPP_LABEL}, et au ${SUPPORT_PHONE_LABEL} pour les questions techniques.`,
  },
  {
    icon: Smartphone,
    title: 'Sur votre téléphone',
    text: 'Zayan s’installe depuis le navigateur, sans magasin d’applications, et vous prévient à chaque commande.',
  },
  {
    icon: Warehouse,
    title: 'Votre boutique et votre dépôt',
    text: 'Suivez le stock de plusieurs emplacements, boutique et dépôt, depuis un seul compte selon votre offre.',
  },
];

export default function Confiance() {
  const demoUrl = shopUrl(DEMO_SHOP_SLUG);
  return (
    <section id={SECTION_IDS.confiance} className="scroll-mt-16 bg-white px-5 py-20 md:py-28">
      <div className="mx-auto grid max-w-6xl gap-14 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-20">
        <div>
          <h2 className="font-display text-balance text-[2.375rem] font-normal leading-[1.05] tracking-[-0.01em] text-zayan-night md:text-[3.5rem]">
            Pensé pour les boutiques du Sénégal.
          </h2>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-ink-soft">
            Les paiements que vos clients utilisent déjà, des prix en francs CFA et une équipe joignable sur WhatsApp.
          </p>

          <a
            href={demoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="group mt-10 flex items-center gap-5 rounded-3xl bg-zayan-soft p-4 pr-6 transition-colors hover:bg-zayan/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zayan"
          >
            <span className="w-[5.5rem] shrink-0">
              <PhoneShot src={THEME_SHOT.THIOURAYE} alt="" sizes="5.5rem" small />
            </span>
            <span className="min-w-0">
              <span className="block text-[17px] font-semibold text-zayan-night">Voir une vraie boutique Zayan</span>
              <span className="mt-1 block text-[15px] leading-snug text-ink-soft">
                {shopHostLabel(DEMO_SHOP_SLUG)} est une boutique de démonstration : parcourez-la comme un client.
              </span>
              <span className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-zayan">
                Ouvrir la boutique
                <ArrowUpRight aria-hidden className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transition-none" />
                <span className="sr-only">(nouvel onglet)</span>
              </span>
            </span>
          </a>
        </div>

        <dl className="divide-y divide-neutral-200 border-y border-neutral-200">
          {FACTS.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex gap-4 py-6">
              <Icon aria-hidden className="mt-0.5 h-6 w-6 shrink-0 text-zayan" strokeWidth={1.75} />
              <div>
                <dt className="text-[17px] font-semibold text-zayan-night">{title}</dt>
                <dd className="mt-1 text-[16px] leading-relaxed text-ink-soft">{text}</dd>
              </div>
            </div>
          ))}
        </dl>
      </div>

      {TESTIMONIALS.length > 0 && (
        <div className="mx-auto mt-20 max-w-6xl">
          <h3 className="font-display text-[1.75rem] font-normal text-zayan-night">Ils vendent avec Zayan</h3>
          <div className="mt-8 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
            {TESTIMONIALS.map((item) => (
              <figure key={`${item.author}-${item.shop}`} className="border-l-2 border-zayan pl-5">
                <blockquote className="font-display text-[1.375rem] leading-snug text-zayan-night">« {item.quote} »</blockquote>
                <figcaption className="mt-3 text-[15px] text-ink-soft">
                  <span className="font-semibold text-zayan-night">{item.author}</span>, {item.shop}
                  {item.city ? `, ${item.city}` : ''}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
