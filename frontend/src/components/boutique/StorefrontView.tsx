'use client';

// Modèle de page d'accueil choisi par le marchand (Minimal, Cosmika…), affiché
// en tête de l'accueil du site de sa boutique (app/boutiques/[slug]/page.tsx).
// Composant client, comme l'était toute la page avant d'être rendue par le
// serveur : les modèles gardent le même fonctionnement.

import type { Vendor } from '@/src/hooks/useVendor';
import StorefrontTemplateMinimal from '@/src/components/boutique/StorefrontTemplateMinimal';
import StorefrontTemplateSplit from '@/src/components/boutique/StorefrontTemplateSplit';
import StorefrontTemplateEditorial from '@/src/components/boutique/StorefrontTemplateEditorial';
import StorefrontTemplateCosmika from '@/src/components/boutique/StorefrontTemplateCosmika';
import StorefrontTemplatePanorama from '@/src/components/boutique/StorefrontTemplatePanorama';
import StorefrontTemplateVitrine from '@/src/components/boutique/StorefrontTemplateVitrine';

const StorefrontView = ({ vendor }: { vendor: Vendor }) => {
  switch (vendor.storefront_template) {
    case 'SPLIT':
      return <StorefrontTemplateSplit vendor={vendor} />;
    case 'EDITORIAL':
      return <StorefrontTemplateEditorial vendor={vendor} />;
    case 'COSMIKA':
      return <StorefrontTemplateCosmika vendor={vendor} />;
    case 'PANORAMA':
      return <StorefrontTemplatePanorama vendor={vendor} />;
    case 'VITRINE':
      return <StorefrontTemplateVitrine vendor={vendor} />;
    default:
      return <StorefrontTemplateMinimal vendor={vendor} />;
  }
};

export default StorefrontView;
