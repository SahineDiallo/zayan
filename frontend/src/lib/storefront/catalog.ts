// Les onze types de section tels que l'éditeur les présente (spec §5.2),
// et les réglages de départ d'une section ajoutée.

import type { Section, SectionSettings, SectionType } from './types';

export const SECTION_INFO: Record<SectionType, { name: string; description: string }> = {
  hero: { name: 'Grande bannière', description: 'Une grande image, un titre et un bouton en haut de la page. Jusqu’à cinq diapositives.' },
  categories: { name: 'Catégories', description: 'Vos catégories en vignettes ; chacune ouvre ses produits.' },
  gammes: { name: 'Gammes', description: 'Vos coffrets, avec leur prix.' },
  products: { name: 'Produits choisis', description: 'Les produits que vous voulez mettre en avant, dans votre ordre.' },
  category_products: { name: 'Produits d’une catégorie', description: 'Les produits d’une catégorie, mis à jour automatiquement.' },
  new_arrivals: { name: 'Nouveautés', description: 'Vos derniers produits ajoutés, mis à jour automatiquement.' },
  image_text: { name: 'Image et texte', description: 'Racontez votre histoire ou votre savoir-faire.' },
  promo: { name: 'Bandeau promo', description: 'Une offre sur la couleur de votre marque, avec un bouton.' },
  features: { name: 'Atouts', description: 'Livraison, paiement, conseil : deux à quatre engagements.' },
  testimonials: { name: 'Témoignages', description: 'Ce que vos clientes disent de vous, avec leur note.' },
  faq: { name: 'Questions fréquentes', description: 'Les réponses aux questions qu’on vous pose souvent.' },
};

export const SECTION_ORDER: SectionType[] = [
  'hero', 'categories', 'products', 'new_arrivals', 'category_products', 'gammes',
  'image_text', 'promo', 'features', 'testimonials', 'faq',
];

/** Ce que la boutique possède déjà, pour remplir une section ajoutée. */
export type StarterContext = {
  shopName: string;
  hasWhatsapp: boolean;
  categories: string[];
  products: string[];
  gammes: string[];
};

/** Pourquoi un type ne peut pas encore être ajouté, ou null. */
export function unavailableReason(type: SectionType, context: StarterContext): string | null {
  if (type === 'categories' && context.categories.length < 2) return 'Il faut des produits dans au moins deux catégories.';
  if (type === 'category_products' && context.categories.length === 0) return 'Ajoutez d’abord un produit.';
  if (type === 'products' && context.products.length === 0) return 'Ajoutez d’abord un produit.';
  if (type === 'gammes' && context.gammes.length === 0) return 'Créez d’abord une gamme.';
  return null;
}

const toShop = { kind: 'page', value: '/boutique' } as const;

/**
 * Réglages de départ. Témoignages et Image et texte attendent le contenu de
 * la marchande (jamais d'avis inventé) : ils restent à compléter.
 */
export function starterSettings<T extends SectionType>(type: T, context: StarterContext): SectionSettings[T] {
  const settings: { [K in SectionType]: SectionSettings[K] } = {
    hero: {
      slides: [{ image: null, title: context.shopName, text: '', button_label: 'Découvrir la boutique', button_link: toShop }],
    },
    categories: {
      title: 'Nos univers',
      items: context.categories.slice(0, 4).map((category) => ({ category, image: null, label: '' })),
    },
    gammes: { title: 'Nos coffrets', gammes: context.gammes.slice(0, 3) },
    products: { title: 'Nos coups de cœur', products: context.products.slice(0, 4) },
    category_products: { title: '', category: context.categories[0] ?? '', count: 4 },
    new_arrivals: { title: 'Nouveautés', count: 8 },
    image_text: {
      image: null, image_position: 'left', title: 'Notre histoire', text: '', button_label: '', button_link: null,
    },
    promo: { image: null, title: 'Offre du moment', text: '', button_label: 'Voir les produits', button_link: toShop },
    features: {
      title: '',
      items: [
        { icon: 'paiement', title: 'Paiement Wave', text: 'Payez en toute sécurité depuis votre téléphone.' },
        { icon: 'livraison', title: 'Commande suivie', text: 'Suivez votre commande en ligne, étape par étape.' },
        ...(context.hasWhatsapp
          ? [{ icon: 'whatsapp' as const, title: 'Conseil sur WhatsApp', text: 'Une question ? Écrivez-nous, nous vous répondons.' }]
          : []),
      ],
    },
    testimonials: { title: 'Ce qu’en disent nos clientes', items: [{ author: '', quote: '', rating: 5 }] },
    faq: {
      title: 'Questions fréquentes',
      items: [{ question: 'Comment payer ma commande ?', answer: 'Par Wave, au moment de la commande.' }],
    },
  };
  return settings[type];
}

export function newSection(type: SectionType, context: StarterContext): Section {
  return { id: crypto.randomUUID(), type, hidden: false, settings: starterSettings(type, context) } as Section;
}

/** Index de section d'un chemin d'erreur du serveur (« sections[2].settings.title » → 2). */
export function errorSectionIndex(path: string): number | null {
  const match = /^sections\[(\d+)\]/.exec(path);
  return match ? Number(match[1]) : null;
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count > 1 ? many : one}`;
}

/** Ligne sous le nom de la section dans la liste de l'éditeur. */
export function sectionSummary(section: Section): string {
  switch (section.type) {
    case 'hero':
      return section.settings.slides[0]?.title || plural(section.settings.slides.length, 'diapositive', 'diapositives');
    case 'categories':
      return section.settings.title || plural(section.settings.items.length, 'catégorie', 'catégories');
    case 'gammes':
      return section.settings.title || plural(section.settings.gammes.length, 'gamme', 'gammes');
    case 'products':
      return section.settings.title || plural(section.settings.products.length, 'produit', 'produits');
    case 'category_products':
    case 'new_arrivals':
      return section.settings.title || plural(section.settings.count, 'produit', 'produits');
    case 'features':
      return section.settings.title || plural(section.settings.items.length, 'atout', 'atouts');
    case 'testimonials':
      return section.settings.title || plural(section.settings.items.length, 'témoignage', 'témoignages');
    case 'faq':
      return section.settings.title || plural(section.settings.items.length, 'question', 'questions');
    default:
      return section.settings.title;
  }
}

const FIELD_LABELS: Record<string, string> = {
  title: 'Titre', text: 'Texte', image: 'Image', alt: 'Description de l’image', button_label: 'Texte du bouton',
  button_link: 'Lien du bouton', slides: 'Diapositives', items: 'Éléments', category: 'Catégorie',
  products: 'Produits', gammes: 'Gammes', count: 'Nombre de produits', label: 'Libellé', author: 'Nom',
  quote: 'Témoignage', rating: 'Note', question: 'Question', answer: 'Réponse', icon: 'Pictogramme',
  announcement: 'Barre d’annonce', menu: 'Menu', footer: 'Pied de page', link: 'Lien',
  instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', theme: 'Thème', brand_color: 'Couleur',
  fonts: 'Polices',
};

/** Erreur du serveur rendue lisible : où (section ou réglage) et quoi. */
export function describeError(path: string, message: string, sections: Section[]): {
  sectionId: string | null;
  place: string;
  text: string;
} {
  const index = errorSectionIndex(path);
  const field = [...path.matchAll(/([a-z_]+)(?:\[\d+\])?/g)].map((m) => m[1]).filter((key) => key in FIELD_LABELS).pop();
  const text = field ? `${FIELD_LABELS[field]} : ${message}` : message;
  if (index !== null) {
    const section = sections[index];
    return { sectionId: section?.id ?? null, place: section ? SECTION_INFO[section.type].name : 'Section', text };
  }
  return { sectionId: null, place: path.startsWith('site') ? 'Réglages du site' : 'Style', text };
}
