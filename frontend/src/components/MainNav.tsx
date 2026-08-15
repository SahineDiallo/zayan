'use client';

import Link from 'next/link';
import { ChevronDown, Percent } from 'lucide-react';

const navLinks = [
  { name: 'Home', href: '/' },
  { name: 'Shop', href: '/boutique', hasDropdown: true },
  { name: 'Categories', href: '/boutique', hasDropdown: true, badge: 'SALE' },
  { name: 'Products', href: '/boutique', hasDropdown: true, badge: 'HOT' },
  { name: 'Top deals', href: '/boutique', hasDropdown: true },
  { name: 'Elements', href: '/boutique', hasDropdown: true },
];

interface MainNavProps {
  sticky?: boolean;
}

const MainNav = ({ sticky = false }: MainNavProps) => {
  return (
    <nav className={`bg-white border-b border-[#eee] ${sticky ? 'shadow-sm' : ''}`}>
      <div className="container mx-auto px-4 h-12 flex items-center justify-between gap-4">
        <ul className="flex items-center gap-6 text-sm font-semibold text-foreground overflow-x-auto min-w-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {navLinks.map((link) => (
            <li key={link.name}>
              <Link href={link.href} className="flex items-center gap-1 py-2 whitespace-nowrap hover:text-primary transition-colors">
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
                {link.hasDropdown && <ChevronDown className="w-3.5 h-3.5 text-body" />}
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/boutique?promo=1" className="hidden sm:flex items-center gap-1.5 text-sm font-semibold text-discount whitespace-nowrap">
          <Percent className="w-4 h-4" />
          Top Offers!
        </Link>
      </div>
    </nav>
  );
};

export default MainNav;
