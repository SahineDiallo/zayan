import LegalPageLayout, { LegalSection } from '@/src/components/legal/LegalPageLayout';

export const metadata = { title: 'Conditions & confidentialité | Zayan' };

const MentionsLegalesPage = () => (
  <LegalPageLayout
    title="Conditions & confidentialité"
    updatedAt="23 août 2026"
    intro="Zayan est une marketplace beauté qui met en relation des vendeurs basés à Dakar avec des acheteurs partout au Sénégal. Cette page explique les conditions d'utilisation du site ainsi que la manière dont vos données personnelles sont traitées."
  >
    <LegalSection title="Qui nous sommes">
      <p>
        Zayan (« nous », « la plateforme ») exploite le site zayan-sn.com. Pour toute question, vous pouvez
        nous joindre au +221 78 821 02 21 ou à contact@zayan-sn.com.
      </p>
    </LegalSection>

    <LegalSection title="Le fonctionnement de la marketplace">
      <p>
        Zayan héberge les boutiques de vendeurs indépendants. Chaque vendeur reste responsable de la
        description, du prix, du stock et de la qualité de ses propres produits. Zayan facilite la mise en
        relation, le paiement et la coordination de la livraison, mais n'est pas le vendeur des produits
        proposés sur les boutiques tierces.
      </p>
    </LegalSection>

    <LegalSection title="Votre compte et vos commandes">
      <p>
        Vous pouvez commander en tant qu'invité ou en créant un compte. Les informations que vous fournissez
        (nom, téléphone, e-mail, adresse de livraison) doivent être exactes — elles sont utilisées uniquement
        pour traiter votre commande et organiser la livraison.
      </p>
    </LegalSection>

    <LegalSection title="Données personnelles">
      <p>Nous collectons les données suivantes lorsque vous utilisez le site :</p>
      <ul className="list-disc pl-5 space-y-1">
        <li>Informations de commande : nom, téléphone, e-mail, adresse/quartier de livraison</li>
        <li>Informations de compte, si vous en créez un</li>
        <li>Informations techniques de base (panier, session) nécessaires au fonctionnement du site</li>
      </ul>
      <p>
        Ces données ne sont jamais vendues à des tiers. Elles sont partagées uniquement avec le(s) vendeur(s)
        concerné(s) par votre commande, dans la mesure nécessaire à sa préparation et sa livraison.
      </p>
      <p>
        Vous pouvez demander à tout moment l'accès, la correction ou la suppression de vos données en nous
        écrivant à contact@zayan-sn.com.
      </p>
    </LegalSection>

    <LegalSection title="Cookies">
      <p>
        Le site utilise des cookies techniques nécessaires au fonctionnement du panier et de la connexion.
        Nous n'utilisons pas de cookies publicitaires tiers à ce jour.
      </p>
    </LegalSection>

    <LegalSection title="Évolution de cette page">
      <p>
        Zayan étant en développement actif, ces conditions pourront évoluer. La date de dernière mise à jour
        est indiquée en haut de cette page.
      </p>
    </LegalSection>
  </LegalPageLayout>
);

export default MentionsLegalesPage;
