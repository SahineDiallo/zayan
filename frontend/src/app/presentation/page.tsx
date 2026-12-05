// app/presentation/page.tsx : la page de présentation de Zayan, pour les
// boutiques de beauté. Adresse interne : elle deviendra l'accueil de
// zayan-sn.com quand la marketplace passera sur marketplace.zayan-sn.com ;
// d'ici là, pas d'indexation (ni dans le plan du site).

import type { Metadata } from 'next';
import AssistantSection from '@/src/components/presentation/AssistantSection';
import Hero from '@/src/components/presentation/Hero';
import Pillars from '@/src/components/presentation/Pillars';
import Pricing from '@/src/components/presentation/Pricing';
import PresentationFooter from '@/src/components/presentation/PresentationFooter';
import PresentationNav from '@/src/components/presentation/PresentationNav';
import ShopSiteSection from '@/src/components/presentation/ShopSiteSection';
import Steps from '@/src/components/presentation/Steps';
import { loadPlans } from '@/src/lib/presentation';

const DESCRIPTION =
  'Site, caisse, stock et commandes au même endroit. Et un assistant WhatsApp qui répond en français comme en wolof.';

export const metadata: Metadata = {
  title: { absolute: 'Zayan — le logiciel des boutiques de beauté au Sénégal' },
  description: DESCRIPTION,
  robots: { index: false, follow: true },
};

// Régénérée au plus toutes les 10 minutes (tarifs lus depuis l'API).
export const revalidate = 600;

export default async function PresentationPage() {
  const plans = await loadPlans();
  return (
    <div id="haut" className="bg-white text-neutral-950">
      <PresentationNav />
      <main>
        <Hero />
        <Pillars />
        <AssistantSection />
        <ShopSiteSection />
        <Steps />
        <Pricing plans={plans} />
      </main>
      <PresentationFooter />
    </div>
  );
}
