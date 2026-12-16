// Options de variante suggérées selon la famille du produit : un parfum se
// décline en contenances, un vêtement en tailles et couleurs, des mèches en
// longueurs. Le vendeur peut toujours créer sa propre option (Modèle, Lot…).
// Module sans dépendance, testé par Node (npm run test:storefront).

export interface SuggestedOption {
  name: string;
  values: string[];
}

const CONTENANCE_SOIN: SuggestedOption = { name: 'Contenance', values: ['50 ml', '100 ml', '250 ml', '500 ml'] };
const TAILLE: SuggestedOption = { name: 'Taille', values: ['S', 'M', 'L', 'XL', 'XXL'] };
const COULEUR: SuggestedOption = { name: 'Couleur', values: ['Noir', 'Blanc', 'Rouge', 'Bleu', 'Vert', 'Doré'] };

const BY_FAMILY: Record<string, SuggestedOption[]> = {
  'Parfums & Fragrances': [{ name: 'Contenance', values: ['30 ml', '50 ml', '100 ml'] }],
  'Soins du visage': [CONTENANCE_SOIN],
  'Soins du corps': [CONTENANCE_SOIN],
  'Hygiène & Bain': [CONTENANCE_SOIN],
  'Huiles & Produits naturels': [CONTENANCE_SOIN],
  Cheveux: [
    { name: 'Longueur', values: ['12 pouces', '16 pouces', '20 pouces', '24 pouces'] },
    { name: 'Couleur', values: ['Noir', 'Brun', 'Blond'] },
    CONTENANCE_SOIN,
  ],
  // Les teintes changent d'une marque à l'autre : le vendeur les saisit.
  Maquillage: [{ name: 'Teinte', values: [] }],
  'Accessoires beauté & Coffrets': [{ name: 'Modèle', values: [] }, COULEUR],
  'Mode et vêtements': [TAILLE, COULEUR, { name: 'Pointure', values: ['37', '38', '39', '40', '41', '42', '43', '44'] }],
  'Tenues africaines': [TAILLE, COULEUR],
  'Bijoux et accessoires': [
    { name: 'Matière', values: ['Or', 'Argent', 'Plaqué or', 'Acier'] },
    { name: 'Taille', values: ['50', '52', '54', '56', '58', '60'] },
    COULEUR,
  ],
  'Épicerie bio et naturelle': [
    { name: 'Poids', values: ['250 g', '500 g', '1 kg'] },
    { name: 'Contenance', values: ['25 cl', '50 cl', '1 L'] },
  ],
};

const COMMON: SuggestedOption[] = [
  { name: 'Contenance', values: ['50 ml', '100 ml', '250 ml'] },
  { name: 'Taille', values: ['S', 'M', 'L', 'XL'] },
  { name: 'Couleur', values: COULEUR.values },
  { name: 'Modèle', values: [] },
];

/** Options suggérées pour un produit de cette famille (nom de la famille racine), ou les plus courantes. */
export function suggestedOptions(family: string | null | undefined): SuggestedOption[] {
  return (family && BY_FAMILY[family]) || COMMON;
}

export interface ValueChip {
  label: string;
  /** null : valeur suggérée qui n'existe pas encore, créée au clic. */
  pkId: string | null;
}

const key = (value: string) => value.trim().toLowerCase();

/** Valeurs à proposer pour une option : les suggérées d'abord (reliées à celles qui existent), puis les autres existantes. */
export function valueChips(existing: readonly { pkId: string; value: string }[], suggested: readonly string[]): ValueChip[] {
  const byKey = new Map(existing.map((v) => [key(v.value), v]));
  const chips: ValueChip[] = suggested.map((label) => {
    const found = byKey.get(key(label));
    return found ? { label: found.value, pkId: found.pkId } : { label, pkId: null };
  });
  const shown = new Set(suggested.map(key));
  for (const v of existing) if (!shown.has(key(v.value))) chips.push({ label: v.value, pkId: v.pkId });
  return chips;
}
