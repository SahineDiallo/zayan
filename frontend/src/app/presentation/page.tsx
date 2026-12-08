// app/presentation/page.tsx : la page de présentation de Zayan, pour les
// boutiques de beauté, de mode et de bijoux. Adresse interne : elle deviendra l'accueil de
// zayan-sn.com quand la marketplace passera sur marketplace.zayan-sn.com ;
// d'ici là, pas d'indexation (ni dans le plan du site).

import type { Metadata } from 'next';
import AssistantSection from '@/src/components/presentation/AssistantSection';
import Curve, { Wave } from '@/src/components/presentation/Curve';
import Faq from '@/src/components/presentation/Faq';
import Hero from '@/src/components/presentation/Hero';
import Pillars from '@/src/components/presentation/Pillars';
import Pricing from '@/src/components/presentation/Pricing';
import PresentationFooter from '@/src/components/presentation/PresentationFooter';
import PresentationNav from '@/src/components/presentation/PresentationNav';
import ShopSiteSection from '@/src/components/presentation/ShopSiteSection';
import Steps from '@/src/components/presentation/Steps';
import type { Plan } from '@/src/hooks/usePlans';
import { loadPlans } from '@/src/lib/presentation';
import { HOME_URL, MARKETPLACE_SUBDOMAIN_ENABLED } from '@/src/lib/shopUrl';

const DESCRIPTION =
  'Zayan réunit le site, la caisse, le stock et les commandes des boutiques de beauté, de mode et de bijoux au Sénégal.';

/** Adresse de la racine, pour les liens absolus des métadonnées (image d'aperçu, adresse de référence). */
const SITE_URL = HOME_URL ?? process.env.NEXT_PUBLIC_URL;

export const metadata: Metadata = {
  metadataBase: SITE_URL ? new URL(SITE_URL) : undefined,
  title: { absolute: 'Zayan — le logiciel des boutiques de beauté, de mode et de bijoux au Sénégal' },
  description: DESCRIPTION,
  // Indexée seulement quand elle est servie à la racine (marketplace sur son
  // sous-domaine, voir proxy.ts) ; sinon /presentation reste une page interne.
  robots: { index: MARKETPLACE_SUBDOMAIN_ENABLED, follow: true },
  alternates: MARKETPLACE_SUBDOMAIN_ENABLED ? { canonical: '/' } : undefined,
  openGraph: { type: 'website', siteName: 'Zayan', locale: 'fr_SN', title: 'Zayan, le logiciel des boutiques de beauté, de mode et de bijoux', description: DESCRIPTION },
};

/** Fiche schema.org « SoftwareApplication » : Zayan et une offre par abonnement. */
function softwareJsonLd(plans: Plan[]): string {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Zayan',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    description: DESCRIPTION,
    offers: plans.map((plan) => ({ '@type': 'Offer', name: plan.name, price: plan.price_month, priceCurrency: 'XOF' })),
  };
  // « < » échappé : un nom ne peut pas fermer la balise <script>.
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

// Régénérée au plus toutes les 10 minutes (tarifs lus depuis l'API).
export const revalidate = 600;

export default async function PresentationPage() {
  const plans = await loadPlans();
  return (
    <div id="haut" className="bg-white text-neutral-950">
      <a href="#contenu" className="sr-only z-50 rounded-full bg-zayan px-4 py-2 font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-3">
        Aller au contenu
      </a>
      <PresentationNav />
      <main id="contenu">
        <Hero />
        <Pillars />
        <Wave from="soft" to="dark" />
        <AssistantSection />
        <Wave from="dark" to="white" />
        <ShopSiteSection />
        <Curve from="white" to="soft" />
        <Steps />
        <Curve from="soft" to="white" />
        <Pricing plans={plans} />
        <Curve from="white" to="soft" />
        <Faq plans={plans} />
        <Wave from="soft" to="dark" />
      </main>
      <PresentationFooter />
      {plans && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: softwareJsonLd(plans) }} />}
    </div>
  );
}
