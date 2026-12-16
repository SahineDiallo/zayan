// Conseils de l'aide à la description, selon la catégorie choisie.
// Le formulaire ne connaît que le nom de la catégorie : les noms ci-dessous
// recopient les familles ajoutées par les migrations catalog 0041 à 0043 (même
// orthographe). Une catégorie inconnue garde le conseil beauté de départ.
// Module pur (aucune importation `@/`) pour être testé par Node seul.

export interface DescriptionHint {
  /** Ce que le vendeur peut préciser, après « Ajoutez quelques détails (facultatif) : ». */
  details: string;
  /** Exemple affiché dans la zone de saisie. */
  example: string;
}

const BEAUTY: DescriptionHint = {
  details: 'texture, usage, public, parfum…',
  example: 'Ex. crème hydratante au karité, peaux sèches, sans parfum',
};

const FASHION: DescriptionHint = {
  details: 'matière, coupe, tailles disponibles, entretien…',
  example: 'Ex. robe en wax, coupe portefeuille, coton, tailles S à XL',
};

const JEWELRY: DescriptionHint = {
  details: 'matière, finition, dimensions…',
  example: 'Ex. créoles en laiton doré, 3 cm, légères',
};

const FOOD: DescriptionHint = {
  details: 'origine, ingrédients, poids ou contenance, conservation…',
  example: 'Ex. miel de mangrove du Saloum, pot de 500 g, non chauffé',
};

const FASHION_NAMES = new Set([
  'Mode et vêtements',
  'Robes', 'Ensembles femme', 'Hauts et tuniques', 'Jupes', 'Pantalons femme', 'Abayas',
  'Chemises', 'Ensembles homme', 'Pantalons homme', 'T-shirts et polos',
  'Sandales et mules', 'Escarpins', 'Baskets', 'Chaussures homme',
  'Vêtements fille', 'Vêtements garçon',
  // Famille ajoutée par la migration catalog 0042.
  'Tenues africaines',
  'Tailles basses', 'Ndokettes', 'Robes africaines',
  'Costumes africains', 'Kaftans', 'Sabadors', 'Djellabas',
  'Grands boubous', 'Tenues africaines enfant',
  'Tissus wax', 'Bazin', 'Pagnes tissés', 'Babouches',
]);

const JEWELRY_NAMES = new Set([
  'Bijoux et accessoires',
  'Colliers', 'Bracelets', 'Boucles d’oreilles', 'Bagues', 'Parures', 'Chevillières',
  'Montres femme', 'Montres homme',
  'Sacs à main', 'Pochettes', 'Portefeuilles',
  'Foulards et voiles', 'Ceintures', 'Lunettes de soleil', 'Accessoires pour cheveux',
]);

// Famille ajoutée par la migration catalog 0043.
const FOOD_NAMES = new Set([
  'Épicerie bio et naturelle',
  'Miels', 'Thés & infusions', 'Cafés', 'Jus & sirops naturels',
  'Céréales & farines', 'Épices & condiments', 'Fruits secs & noix',
  'Superaliments', 'Huiles alimentaires', 'Confitures & pâtes à tartiner',
  'Biscuits & snacks sains', 'Coffrets gourmands',
]);

/** Le conseil à afficher pour la catégorie `categoryName` (beauté par défaut). */
export function descriptionHint(categoryName: string | null | undefined): DescriptionHint {
  const name = categoryName?.trim() ?? '';
  if (FASHION_NAMES.has(name)) return FASHION;
  if (JEWELRY_NAMES.has(name)) return JEWELRY;
  if (FOOD_NAMES.has(name)) return FOOD;
  return BEAUTY;
}
