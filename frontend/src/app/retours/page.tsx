import Link from 'next/link';
import LegalPageLayout, { LegalSection } from '@/src/components/legal/LegalPageLayout';

export const metadata = { title: 'Retours & échanges | Zayan' };

const RetoursPage = () => (
  <LegalPageLayout
    title="Retours & échanges"
    updatedAt="23 août 2026"
    intro="Nous voulons que vous soyez satisfait(e) de vos achats sur Zayan. Voici comment fonctionnent les retours et échanges."
  >
    <LegalSection title="Délai de retour">
      <p>
        Vous disposez de <strong className="text-foreground">14 jours</strong> à compter de la réception de
        votre commande pour demander un retour ou un échange.
      </p>
    </LegalSection>

    <LegalSection title="Conditions">
      <ul className="list-disc pl-5 space-y-1">
        <li>Le produit doit être non ouvert, non utilisé et dans son emballage d&apos;origine.</li>
        <li>
          Pour des raisons d&apos;hygiène, les produits cosmétiques déjà ouverts ou utilisés ne peuvent pas
          être repris, sauf en cas de produit défectueux ou non conforme à la commande.
        </li>
        <li>Merci de conserver votre numéro de commande, il vous sera demandé.</li>
      </ul>
    </LegalSection>

    <LegalSection title="Comment faire une demande">
      <p>
        Contactez-nous au +221 78 821 02 21 ou à contact@zayan-sn.com avec votre numéro de commande et le
        motif du retour. Nous nous coordonnons ensuite avec le vendeur concerné pour organiser la reprise du
        produit.
      </p>
    </LegalSection>

    <LegalSection title="Remboursement">
      <p>
        Une fois le retour reçu et vérifié, le remboursement est effectué selon le moyen de paiement utilisé
        à la commande, ou par un avoir, selon ce qui convient le mieux à votre situation.
      </p>
    </LegalSection>

    <LegalSection title="Produit défectueux ou erreur de commande">
      <p>
        Si vous recevez un produit endommagé, défectueux, ou différent de ce que vous avez commandé,
        contactez-nous dès que possible — ces cas sont traités en priorité et les frais de retour sont pris
        en charge.
      </p>
    </LegalSection>

    <p className="text-sm text-body">
      Des questions sur la livraison ? Consultez notre page{' '}
      <Link href="/livraison" className="text-primary font-semibold hover:underline">Livraison</Link>.
    </p>
  </LegalPageLayout>
);

export default RetoursPage;
