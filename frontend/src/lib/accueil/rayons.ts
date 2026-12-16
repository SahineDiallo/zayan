// Partie « Votre rayon » de l'accueil : pour chaque type de boutique, une fiche
// produit d'exemple avec ses variantes, et ce que Zayan fait pour ce rayon.
// Chaque phrase suit une fonction réelle : variantes (catalog ProductVariant),
// code-barres à la caisse, alerte de stock bas sur WhatsApp
// (check_low_stock), photos multiples (ProductImage), vidéos TikTok, gammes
// (GammeDeProduit), description proposée à la création du produit.
// Module pur, testé par node:test.

/** Même seuil que l'application (catalog/views.py, check_low_stock) : stock bas sous 5. */
export const LOW_STOCK_THRESHOLD = 5;

export type StockState = 'ok' | 'bas' | 'rupture';

export function stockState(stock: number): StockState {
  if (stock <= 0) return 'rupture';
  return stock < LOW_STOCK_THRESHOLD ? 'bas' : 'ok';
}

export type Rayon = {
  id: string;
  label: string;
  product: string;
  /** Ce qui distingue les variantes : contenance, taille… */
  option: string;
  variants: { name: string; price: number; stock: number }[];
  points: string[];
};

export const RAYONS: Rayon[] = [
  {
    id: 'parfums',
    label: 'Parfums et cosmétiques',
    product: 'Eau de parfum Nuit de Saly',
    option: 'Contenance',
    variants: [{ name: '30 ml', price: 9000, stock: 12 }, { name: '50 ml', price: 14500, stock: 3 }, { name: '100 ml', price: 22000, stock: 9 }],
    points: [
      'Une variante par contenance, avec son prix, son stock et son code-barres.',
      'À la caisse, le code-barres du flacon se scanne avec une douchette ou l’appareil photo du téléphone.',
      'Une alerte WhatsApp vous prévient quand une contenance passe sous 5 pièces.',
    ],
  },
  {
    id: 'mode',
    label: 'Mode et vêtements',
    product: 'Robe portefeuille en wax',
    option: 'Taille et couleur',
    variants: [{ name: 'M, indigo', price: 18000, stock: 6 }, { name: 'L, indigo', price: 18000, stock: 2 }, { name: 'M, ocre', price: 18000, stock: 8 }],
    points: [
      'Tailles et couleurs en variantes : vous suivez le stock taille par taille.',
      'Sur votre site, le client choisit sa taille et sa couleur avant de commander.',
      'Ajoutez vos vidéos TikTok à la fiche du produit.',
    ],
  },
  {
    id: 'bijoux',
    label: 'Bijoux et accessoires',
    product: 'Créoles martelées',
    option: 'Finition et taille',
    variants: [{ name: 'Doré, 3 cm', price: 7500, stock: 10 }, { name: 'Argenté, 3 cm', price: 7500, stock: 4 }, { name: 'Doré, 5 cm', price: 9500, stock: 7 }],
    points: [
      'Finitions et tailles en variantes, chacune avec son prix.',
      'Plusieurs photos par produit sur votre site.',
      'Regroupez vos pièces en gammes : une collection, une parure, un coffret.',
    ],
  },
  {
    id: 'soins',
    label: 'Beauté et soins',
    product: 'Beurre de karité',
    option: 'Format',
    variants: [{ name: '100 g', price: 3000, stock: 15 }, { name: '250 g', price: 6000, stock: 4 }, { name: '500 g', price: 11000, stock: 0 }],
    points: [
      'Un format par variante : 100 g, 250 g, 500 g.',
      'Composez vos rituels et vos coffrets avec les gammes.',
      'Zayan vous propose une description pour la fiche produit, à relire avant d’enregistrer.',
    ],
  },
];
