import LegalPageLayout, { LegalSection } from '@/src/components/legal/LegalPageLayout';

export const metadata = { title: 'Paiements | Zayan' };

const PaiementsPage = () => (
  <LegalPageLayout
    title="Paiements"
    updatedAt="23 août 2026"
    intro="Voici les moyens de paiement actuellement disponibles sur Zayan."
  >
    <LegalSection title="Moyens de paiement disponibles">
      <ul className="list-disc pl-5 space-y-1">
        <li>
          <strong className="text-foreground">Paiement à la livraison</strong> — vous payez en espèces au
          moment de recevoir votre commande.
        </li>
        <li>
          <strong className="text-foreground">Orange Money</strong> — paiement coordonné directement au
          moment de la commande.
        </li>
      </ul>
      <p>
        <strong className="text-foreground">Wave</strong> arrive très bientôt sur Zayan — nous finalisons
        l&apos;intégration.
      </p>
    </LegalSection>

    <LegalSection title="Sécurité">
      <p>
        Zayan ne stocke aucune information bancaire sensible. Les échanges liés au paiement se font
        directement avec le vendeur ou via l&apos;opérateur de paiement mobile choisi.
      </p>
    </LegalSection>

    <LegalSection title="Une question sur un paiement ?">
      <p>Contactez-nous au +221 78 821 02 21 ou à contact@zayan-sn.com avec votre numéro de commande.</p>
    </LegalSection>
  </LegalPageLayout>
);

export default PaiementsPage;
