'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronDown, Menu } from 'lucide-react';
import { navLinks } from '@/src/data/navigation';

interface MainNavProps {
  sticky?: boolean;
}

const ALL_CATEGORIES = '__all_categories__';

const allCategoriesLinks = [
  { label: 'Soins du visage', href: '/boutique?categories=soins-du-visage' },
  { label: 'Maquillage', href: '/boutique?categories=maquillage' },
  { label: 'Cheveux', href: '/boutique?categories=cheveux' },
  { label: 'Parfums', href: '/boutique?categories=parfums' },
  { label: 'Corps & bain', href: '/boutique?categories=corps-bain' },
];

const MainNav = ({ sticky = false }: MainNavProps) => {
  const [openItem, setOpenItem] = useState<string | null>(null);
  const [panelLeft, setPanelLeft] = useState(0);
  const navRef = useRef<HTMLElement>(null);
  const itemRefs = useRef<Record<string, HTMLElement | null>>({});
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
  const isAllCategoriesOpen = openItem === ALL_CATEGORIES;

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
    <nav ref={navRef} className={`hidden md:block relative bg-white border-t border-b border-[#eee] ${sticky ? 'shadow-sm' : ''}`} onMouseLeave={closeSoon}>
      <div className="site-container px-4 h-12 flex items-center gap-6">
        <button
          type="button"
          ref={(el) => { itemRefs.current[ALL_CATEGORIES] = el; }}
          onMouseEnter={() => openNow(ALL_CATEGORIES)}
          onClick={() => (isAllCategoriesOpen ? setOpenItem(null) : openNow(ALL_CATEGORIES))}
          aria-expanded={isAllCategoriesOpen}
          className="flex items-center gap-2 text-base font-medium text-foreground whitespace-nowrap shrink-0"
        >
          <Menu className="w-4 h-4" />
          Catégories
        </button>

        <ul className="flex items-center gap-6 text-base font-medium text-foreground overflow-x-auto min-w-0 flex-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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
                      link.badge === 'PROMO' ? 'bg-[#e6f7e6] text-[#2a7a25]' : 'bg-discount/10 text-discount'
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
        <Link href="/boutique?promo=1" className="hidden sm:flex items-center gap-1 text-base font-medium text-foreground whitespace-nowrap">
          Top Offers!
          <ChevronDown className="w-3.5 h-3.5" />
        </Link>
      </div>

      {isAllCategoriesOpen && (
        <div
          onMouseEnter={() => { if (closeTimeout.current) clearTimeout(closeTimeout.current); }}
          onMouseLeave={closeSoon}
          style={{ left: panelLeft }}
          className="absolute top-full z-50 bg-white border border-[#eee] rounded-b-md shadow-lg p-6"
        >
          <div className="min-w-[220px]">
            <h4 className="text-xs font-bold uppercase tracking-wide text-primary mb-3">Catégories</h4>
            <ul className="space-y-2">
              {allCategoriesLinks.map((item) => (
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
        </div>
      )}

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
