import Link from 'next/link';
import LegalPageLayout, { LegalSection } from '@/src/components/legal/LegalPageLayout';

export const metadata = { title: 'Livraison | Zayan' };

const LivraisonPage = () => (
  <LegalPageLayout
    title="Livraison"
    updatedAt="23 août 2026"
    intro="Zayan livre actuellement à Dakar et dans les quartiers environnants. Voici comment fonctionne la livraison."
  >
    <LegalSection title="Zones de livraison">
      <p>
        Au moment de commander, vous choisissez votre quartier de livraison parmi la liste proposée à
        l&apos;étape de commande. Si votre quartier n&apos;apparaît pas dans la liste, contactez-nous — nous
        élargissons progressivement notre couverture.
      </p>
    </LegalSection>

    <LegalSection title="Frais de livraison">
      <p>
        Les frais de livraison varient selon le quartier et le vendeur, et sont toujours affichés avant le
        paiement, à l&apos;étape de commande. Aucun frais caché.
      </p>
    </LegalSection>

    <LegalSection title="Délais">
      <p>
        Une fois votre commande confirmée, le vendeur prépare et organise la livraison. Les délais peuvent
        varier selon votre quartier et la disponibilité du produit — vous serez contacté(e) directement pour
        convenir de la livraison.
      </p>
    </LegalSection>

    <LegalSection title="Suivi de commande">
      <p>
        Pour toute question sur une commande en cours, contactez-nous avec votre numéro de commande au
        +221 78 821 02 21 ou à contact@zayan-sn.com.
      </p>
    </LegalSection>

    <p className="text-sm text-body">
      Voir aussi nos moyens de{' '}
      <Link href="/paiements" className="text-primary font-semibold hover:underline">paiement</Link>.
    </p>
  </LegalPageLayout>
);

export default LivraisonPage;
