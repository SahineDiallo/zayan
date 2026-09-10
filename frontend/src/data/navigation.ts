export interface DropdownColumn {
  heading: string;
  links?: { label: string; href: string }[];
  categoryItems?: { label: string; href: string; image: string }[];
  productItems?: { label: string; href: string; image: string; price: string }[];
  cta?: { label: string; href: string };
  bannerImage?: { src: string; alt: string };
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
        heading: 'Découvrir',
        cta: { label: 'Nos boutiques', href: '/boutiques' },
        bannerImage: { src: '/banner_zayan.jpg', alt: 'Découvrez nos boutiques' },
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
    name: 'Gammes',
    href: '/gammes',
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
        ],
      },
    ],
  },
  {
    name: 'Promotion',
    href: '/boutique?promo=1',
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
