'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronDown, Percent } from 'lucide-react';

interface DropdownColumn {
  heading: string;
  links?: { label: string; href: string }[];
  categoryItems?: { label: string; href: string; image: string }[];
  productItems?: { label: string; href: string; image: string; price: string }[];
}

interface NavLink {
  name: string;
  href: string;
  badge?: string;
  dropdown?: DropdownColumn[];
}

const navLinks: NavLink[] = [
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

interface MainNavProps {
  sticky?: boolean;
}

const MainNav = ({ sticky = false }: MainNavProps) => {
  const [openItem, setOpenItem] = useState<string | null>(null);
  const [panelLeft, setPanelLeft] = useState(0);
  const navRef = useRef<HTMLElement>(null);
  const itemRefs = useRef<Record<string, HTMLLIElement | null>>({});
  const closeTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const openNow = (name: string) => {
    if (closeTimeout.current) clearTimeout(closeTimeout.current);
    const li = itemRefs.current[name];
    if (li && navRef.current) {
      setPanelLeft(li.getBoundingClientRect().left - navRef.current.getBoundingClientRect().left);
    }
    setOpenItem(name);
  };

  const closeSoon = () => {
    closeTimeout.current = setTimeout(() => setOpenItem(null), 150);
  };

  const activeDropdown = navLinks.find((l) => l.name === openItem)?.dropdown;

  useEffect(() => {
    if (!openItem) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenItem(null);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setOpenItem(null);
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [openItem]);

  return (
    <nav ref={navRef} className={`relative bg-white border-b border-[#eee] ${sticky ? 'shadow-sm' : ''}`} onMouseLeave={closeSoon}>
      <div className="container mx-auto px-4 h-12 flex items-center justify-between gap-4">
        <ul className="flex items-center gap-6 text-sm font-semibold text-foreground overflow-x-auto min-w-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {navLinks.map((link) => (
            <li
              key={link.name}
              ref={(el) => { itemRefs.current[link.name] = el; }}
              onMouseEnter={() => link.dropdown && openNow(link.name)}
            >
              <Link
                href={link.href}
                aria-expanded={openItem === link.name}
                onClick={(e) => {
                  if (link.dropdown) {
                    e.preventDefault();
                    if (openItem === link.name) {
                      setOpenItem(null);
                    } else {
                      openNow(link.name);
                    }
                  }
                }}
                className="flex items-center gap-1 py-2 whitespace-nowrap hover:text-primary transition-colors"
              >
                {link.name}
                {link.badge && (
                  <span
                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                      link.badge === 'SALE' ? 'bg-[#e6f7e6] text-[#2a7a25]' : 'bg-discount/10 text-discount'
                    }`}
                  >
                    {link.badge}
                  </span>
                )}
                {link.dropdown && (
                  <ChevronDown className={`w-3.5 h-3.5 text-body transition-transform ${openItem === link.name ? 'rotate-180' : ''}`} />
                )}
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/boutique?promo=1" className="hidden sm:flex items-center gap-1.5 text-sm font-semibold text-discount whitespace-nowrap">
          <Percent className="w-4 h-4" />
          Top Offers!
        </Link>
      </div>

      {activeDropdown && (
        <div
          onMouseEnter={() => { if (closeTimeout.current) clearTimeout(closeTimeout.current); }}
          onMouseLeave={closeSoon}
          style={{ left: panelLeft }}
          className="absolute top-full z-50 flex gap-8 bg-white border border-[#eee] rounded-b-md shadow-lg p-6 min-w-[280px]"
        >
          {activeDropdown.map((column) => (
            <div key={column.heading} className={column.links ? 'min-w-[160px]' : 'min-w-[220px]'}>
              <h4 className="text-xs font-bold uppercase tracking-wide text-primary mb-3">{column.heading}</h4>

              {column.links && (
                <ul className="space-y-2">
                  {column.links.map((item) => (
                    <li key={item.label}>
                      <Link
                        href={item.href}
                        onClick={() => setOpenItem(null)}
                        className="text-sm text-body hover:text-primary transition-colors whitespace-nowrap block"
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}

              {column.categoryItems && (
                <ul className="grid grid-cols-2 gap-3">
                  {column.categoryItems.map((item) => (
                    <li key={item.label}>
                      <Link
                        href={item.href}
                        onClick={() => setOpenItem(null)}
                        className="flex items-center gap-2 group"
                      >
                        <span className="relative w-9 h-9 rounded-full overflow-hidden shrink-0 bg-[#f8f8f8]">
                          <Image src={item.image} alt={item.label} fill sizes="36px" className="object-cover" />
                        </span>
                        <span className="text-sm text-body group-hover:text-primary transition-colors whitespace-nowrap">{item.label}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}

              {column.productItems && (
                <ul className="space-y-3">
                  {column.productItems.map((item) => (
                    <li key={item.label}>
                      <Link
                        href={item.href}
                        onClick={() => setOpenItem(null)}
                        className="flex items-center gap-3 group"
                      >
                        <span className="relative w-10 h-10 rounded overflow-hidden shrink-0 bg-[#f8f8f8]">
                          <Image src={item.image} alt={item.label} fill sizes="40px" className="object-cover" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm text-body group-hover:text-primary transition-colors line-clamp-1">{item.label}</span>
                          <span className="block text-xs font-semibold text-discount">{item.price}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </nav>
  );
};

export default MainNav;
