import Link from 'next/link';
import LegalPageLayout, { LegalSection } from '@/src/components/legal/LegalPageLayout';

export const metadata = { title: 'À propos | Zayan' };

const AProposPage = () => (
  <LegalPageLayout title="À propos de Zayan">
    <LegalSection title="Notre mission">
      <p>
        Zayan est une marketplace beauté qui met en avant des vendeurs basés à Dakar — soins du visage,
        maquillage, cheveux, parfums, et soins du corps — et les rend accessibles à des acheteurs partout au
        Sénégal, avec une commande simple et une livraison coordonnée directement avec chaque vendeur.
      </p>
    </LegalSection>

    <LegalSection title="Comment ça marche">
      <p>
        Chaque boutique sur Zayan est tenue par un vendeur indépendant, responsable de ses propres produits.
        Zayan s&apos;occupe de la vitrine, de la commande, du paiement et de la coordination de la livraison,
        pour que chaque vendeur puisse se concentrer sur ce qu&apos;il fait de mieux : sa marque.
      </p>
    </LegalSection>

    <LegalSection title="Vous êtes une marque beauté ?">
      <p>
        Si vous vendez des produits de beauté à Dakar et souhaitez toucher plus de clients,{' '}
        <Link href="https://marchands.zayan-sn.com" className="text-primary font-semibold hover:underline">
          créez votre boutique sur Zayan
        </Link>
        .
      </p>
    </LegalSection>

    <LegalSection title="Nous contacter">
      <p>Une question ? Écrivez-nous au +221 78 821 02 21 ou à contact@zayan-sn.com.</p>
    </LegalSection>
  </LegalPageLayout>
);

export default AProposPage;
