'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, Percent } from 'lucide-react';

interface DropdownColumn {
  heading: string;
  links: { label: string; href: string }[];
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
        heading: 'Bons plans',
        links: [
          { label: 'Bons plans du jour', href: '/boutique?promo=1' },
          { label: 'Ventes flash', href: '/boutique?promo=1&sort=flash' },
          { label: 'Codes promo', href: '/boutique?promo=1' },
          { label: 'Coffrets à prix réduit', href: '/creer-ensemble' },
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
            <div key={column.heading} className="min-w-[160px]">
              <h4 className="text-xs font-bold uppercase tracking-wide text-primary mb-3">{column.heading}</h4>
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
            </div>
          ))}
        </div>
      )}
    </nav>
  );
};

export default MainNav;
