export interface DropdownColumn {
  heading: string;
  links?: { label: string; href: string }[];
  categoryItems?: { label: string; href: string; image: string }[];
  productItems?: { label: string; href: string; image: string; price: string }[];
}

export interface NavLink {
  name: string;
  href: string;
  badge?: string;
  dropdown?: DropdownColumn[];
}

export const navLinks: NavLink[] = [
  {
    name: 'Boutique',
    href: '/boutique',
    dropdown: [
      {
        heading: 'Catégories',
        links: [
          { label: 'Soins du visage', href: '/boutique?categories=soins-du-visage' },
          { label: 'Maquillage', href: '/boutique?categories=maquillage' },
          { label: 'Cheveux', href: '/boutique?categories=produits-cheveux' },
          { label: 'Parfums', href: '/boutique?categories=parfums' },
          { label: 'Corps & bain', href: '/boutique?categories=bain-corps' },
        ],
      },
      {
        heading: 'Navigation',
        links: [
          { label: 'Toute la boutique', href: '/boutique' },
          { label: 'Panier', href: '/panier' },
          { label: 'Nouveautés', href: '/boutique?sort=newest' },
          { label: 'Meilleures ventes', href: '/meilleures-ventes' },
        ],
      },
      {
        heading: 'Populaire',
        links: [
          { label: 'Coffrets', href: '/creer-ensemble' },
          { label: 'Offres du moment', href: '/boutique?promo=1' },
          { label: 'Toutes les marques', href: '/boutique' },
        ],
      },
    ],
  },
  {
    name: 'Promotions',
    href: '/boutique?promo=1',
    badge: 'PROMO',
    dropdown: [
      {
        heading: 'Soin du visage',
        links: [
          { label: 'Poudre & anti-cernes', href: '/boutique?categories=poudre-anti-cernes' },
          { label: 'Éclat', href: '/boutique?categories=eclat' },
          { label: 'Vitamine C', href: '/boutique?categories=vitamine-c' },
          { label: 'Hydratants', href: '/boutique?categories=cremes-hydratantes' },
        ],
      },
      {
        heading: 'Soin ciblé',
        links: [
          { label: 'Crèmes', href: '/boutique?categories=cremes-hydratantes' },
          { label: 'Anti-cernes', href: '/boutique?categories=correcteurs' },
          { label: 'Sérums', href: '/boutique?categories=serums-visage' },
        ],
      },
    ],
  },
  {
    name: 'Nouveautés',
    href: '/boutique?sort=newest',
    badge: 'NOUVEAU',
    dropdown: [
      {
        heading: 'Produits',
        links: [
          { label: 'Nouveautés', href: '/boutique?sort=newest' },
          { label: 'Meilleures ventes', href: '/meilleures-ventes' },
          { label: 'En promotion', href: '/boutique?promo=1' },
          { label: 'Coffrets', href: '/creer-ensemble' },
          { label: 'Tous les produits', href: '/boutique' },
        ],
      },
    ],
  },
  {
    name: 'Bonnes affaires',
    href: '/boutique?promo=1',
    dropdown: [
      {
        heading: 'Par catégorie',
        categoryItems: [
          { label: 'Anti-cernes', href: '/boutique?categories=correcteurs', image: '/template/categories/cat-01.jpg' },
          { label: 'Crèmes', href: '/boutique?categories=cremes-hydratantes', image: '/template/categories/cat-02.jpg' },
          { label: 'Sérum', href: '/boutique?categories=serums-visage', image: '/template/categories/cat-03.jpg' },
          { label: 'Hydratant', href: '/boutique?categories=cremes-hydratantes', image: '/template/categories/cat-04.jpg' },
          { label: 'Exfoliant', href: '/boutique?categories=exfoliants', image: '/template/categories/cat-05.jpg' },
          { label: 'Fond de teint', href: '/boutique?categories=fond-de-teint', image: '/template/categories/cat-06.jpg' },
          { label: 'Cosméceutique', href: '/boutique?categories=cosmeceutique', image: '/template/categories/cat-07.jpg' },
          { label: 'Crèmes de nuit', href: '/boutique?categories=cremes-de-nuit', image: '/template/categories/cat-08.jpg' },
        ],
      },
      {
        heading: 'Les mieux notés',
        productItems: [
          { label: 'Ren Acide Hyaluronique 2% + B5 30ml', href: '/boutique', image: '/template/products/09-600x600.jpg', price: '39 000 FCFA' },
          { label: 'Capsules de Beauté Nutritives Super C', href: '/boutique', image: '/template/products/14-600x600.jpg', price: '5 000 – 39 000 FCFA' },
          { label: "Paula's Choice Fluide Hydratant SPF50 60ml", href: '/boutique', image: '/template/products/01-600x600.jpg', price: '2 900 – 3 300 FCFA' },
          { label: 'Eve Lom Huile de Soin Régénérante 30ml', href: '/boutique', image: '/template/products/16-600x600.jpg', price: '9 900 – 11 900 FCFA' },
          { label: 'Mz Skin Huile Antioxydante Revitalisante 30ml', href: '/boutique', image: '/template/products/20-600x600.jpg', price: '5 000 FCFA' },
          { label: 'Charlotte Tilbury Duo Magique pour la Peau', href: '/boutique', image: '/template/products/18-600x600.jpg', price: '6 800 FCFA' },
        ],
      },
    ],
  },
  {
    name: 'Aide',
    href: '/a-propos',
    dropdown: [
      {
        heading: 'Zayan',
        links: [
          { label: 'À propos', href: '/a-propos' },
          { label: 'Blog', href: '/blog' },
          { label: 'Contact', href: '/contact' },
          { label: 'FAQ', href: '/faq' },
        ],
      },
    ],
  },
];
