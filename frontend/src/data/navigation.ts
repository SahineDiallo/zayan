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
  { name: 'Home', href: '/' },
  {
    name: 'Shop',
    href: '/boutique',
    dropdown: [
      {
        heading: 'Catégories',
        links: [
          { label: 'Soins du visage', href: '/boutique?categories=soins-du-visage' },
          { label: 'Maquillage', href: '/boutique?categories=maquillage' },
          { label: 'Cheveux', href: '/boutique?categories=cheveux' },
          { label: 'Parfums', href: '/boutique?categories=parfums' },
          { label: 'Corps & bain', href: '/boutique?categories=corps-bain' },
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
    name: 'Categories',
    href: '/boutique',
    badge: 'SALE',
    dropdown: [
      {
        heading: 'Soin du visage',
        links: [
          { label: 'Poudre & concealer', href: '/boutique?categories=powder-concealer' },
          { label: 'Éclat & brightening', href: '/boutique?categories=brightening' },
          { label: 'Vitamine C', href: '/boutique?categories=vitamin-c' },
          { label: 'Hydratants', href: '/boutique?categories=moisturiser' },
        ],
      },
      {
        heading: 'Soin ciblé',
        links: [
          { label: 'Crèmes', href: '/boutique?categories=creams' },
          { label: 'Concealer', href: '/boutique?categories=concealer' },
          { label: 'Sérums', href: '/boutique?categories=serum' },
        ],
      },
    ],
  },
  {
    name: 'Products',
    href: '/boutique',
    badge: 'HOT',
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
    name: 'Top deals',
    href: '/boutique',
    dropdown: [
      {
        heading: 'Shop By',
        categoryItems: [
          { label: 'Concealer', href: '/boutique?categories=concealer', image: '/template/categories/cat-01.jpg' },
          { label: 'Creams', href: '/boutique?categories=creams', image: '/template/categories/cat-02.jpg' },
          { label: 'Serum', href: '/boutique?categories=serum', image: '/template/categories/cat-03.jpg' },
          { label: 'Moisturiser', href: '/boutique?categories=moisturiser', image: '/template/categories/cat-04.jpg' },
          { label: 'Exfoliating', href: '/boutique?categories=exfoliating', image: '/template/categories/cat-05.jpg' },
          { label: 'Foundation', href: '/boutique?categories=foundation', image: '/template/categories/cat-06.jpg' },
          { label: 'Cosmeceutical', href: '/boutique?categories=cosmeceutical', image: '/template/categories/cat-07.jpg' },
          { label: 'Night Creams', href: '/boutique?categories=night-creams', image: '/template/categories/cat-08.jpg' },
        ],
      },
      {
        heading: 'Top Rated',
        productItems: [
          { label: 'Ren Hyaluronic Acid 2% + B5 30ml', href: '/boutique', image: '/template/products/09-600x600.jpg', price: '$390' },
          { label: 'Super C Smart Nutrient Beauty Capsules', href: '/boutique', image: '/template/products/14-600x600.jpg', price: '$50 – $390' },
          { label: "Paula's Resist Hydrating Fluid Spf50 60ml", href: '/boutique', image: '/template/products/01-600x600.jpg', price: '$29 – $33' },
          { label: 'Eve Lom Renewal Treatment Oil 30ml', href: '/boutique', image: '/template/products/16-600x600.jpg', price: '$99 – $119' },
          { label: 'Mz Skin Reviving Antioxidant Glow Oil 30ml', href: '/boutique', image: '/template/products/20-600x600.jpg', price: '$50' },
          { label: 'Charlotte Tilbury Magic Skin Duo', href: '/boutique', image: '/template/products/18-600x600.jpg', price: '$68' },
        ],
      },
    ],
  },
  {
    name: 'Elements',
    href: '/a-propos',
    dropdown: [
      {
        heading: 'Zayan',
        links: [
          { label: 'About Us', href: '/a-propos' },
          { label: 'Blog', href: '/blog' },
          { label: 'Contact Us', href: '/contact' },
          { label: 'FAQs', href: '/faq' },
        ],
      },
    ],
  },
];
