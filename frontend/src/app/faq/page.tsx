import Link from 'next/link';
import LegalPageLayout, { LegalSection } from '@/src/components/legal/LegalPageLayout';

export const metadata = { title: 'FAQ | Zayan' };

const FaqPage = () => (
  <LegalPageLayout title="FAQ" updatedAt="23 août 2026">
    <LegalSection title="Comment passer commande ?">
      <p>
        Parcourez la boutique, ajoutez vos produits au panier, puis renseignez vos coordonnées et votre
        quartier de livraison à l&apos;étape de commande. Vous pouvez commander sans créer de compte.
      </p>
    </LegalSection>

    <LegalSection title="Quels moyens de paiement acceptez-vous ?">
      <p>
        Paiement à la livraison et Orange Money dès aujourd&apos;hui, Wave très bientôt. Détails sur notre
        page{' '}
        <Link href="/paiements" className="text-primary font-semibold hover:underline">Paiements</Link>.
      </p>
    </LegalSection>

    <LegalSection title="Où livrez-vous ?">
      <p>
        Nous livrons à Dakar et dans les quartiers environnants. Détails sur notre page{' '}
        <Link href="/livraison" className="text-primary font-semibold hover:underline">Livraison</Link>.
      </p>
    </LegalSection>

    <LegalSection title="Puis-je retourner un produit ?">
      <p>
        Oui, sous 14 jours si le produit n&apos;a pas été ouvert. Détails sur notre page{' '}
        <Link href="/retours" className="text-primary font-semibold hover:underline">Retours & échanges</Link>.
      </p>
    </LegalSection>

    <LegalSection title="Les produits sont-ils vendus par Zayan ou par des vendeurs indépendants ?">
      <p>
        Zayan est une marketplace : chaque boutique appartient à un vendeur indépendant, responsable de ses
        propres produits. Zayan facilite la commande, le paiement et la livraison.
      </p>
    </LegalSection>

    <LegalSection title="Comment devenir vendeur sur Zayan ?">
      <p>
        Rendez-vous sur notre page{' '}
        <Link href="https://marchands.zayan-sn.com" className="text-primary font-semibold hover:underline">
          Devenir vendeur
        </Link>{' '}
        pour créer votre boutique.
      </p>
    </LegalSection>

    <LegalSection title="Comment vous contacter ?">
      <p>Au +221 78 821 02 21 ou à contact@zayan-sn.com — nous répondons directement.</p>
    </LegalSection>
  </LegalPageLayout>
);

export default FaqPage;
