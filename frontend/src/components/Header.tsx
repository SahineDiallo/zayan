'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Phone, Search, ShoppingCart, User } from 'lucide-react';
import { useCart } from '@/src/hooks/useCart';
import TopUtilityBar from './TopUtilityBar';
import MainNav from './MainNav';
import MobileMenu from './MobileMenu';

const CONTACT_PHONE = '+221 78 821 02 21';

const categories = [
  'Toutes les catégories',
  'Soins du visage',
  'Maquillage',
  'Cheveux',
  'Parfums',
  'Corps & bain',
];

const Header = () => {
  const { itemCount: totalItems, total } = useCart();
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState(categories[0]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/boutique?search=${encodeURIComponent(searchQuery)}`);
    }
  };

  return (
    <header>
      <TopUtilityBar />

      <div className="bg-white">
        <div className="container mx-auto px-4 h-16 md:h-20 flex items-center justify-between gap-4 md:gap-8">
          <div className="flex items-center gap-3 md:gap-8 min-w-0">
            <MobileMenu />
            <Link href="/" className="shrink-0">
              <Image src="/zayan_logo.png" alt="Zayan" width={140} height={37} className="object-contain h-7 w-auto md:h-9" priority />
            </Link>
          </div>

          <form onSubmit={handleSearch} className="hidden md:flex flex-1 max-w-2xl items-center border border-primary rounded-md overflow-hidden">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="bg-[#f5f5f5] text-sm text-body px-3 py-2.5 border-r border-[#ddd] outline-none max-w-[180px]"
            >
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher des produits..."
              className="flex-1 px-3 py-2.5 text-sm outline-none"
            />
            <button type="submit" aria-label="Rechercher" className="bg-primary hover:bg-primary-dark transition-colors px-4 py-2.5">
              <Search className="w-4 h-4 text-white" />
            </button>
          </form>

          <div className="flex items-center gap-4 md:gap-6 shrink-0">
            <a href={`tel:${CONTACT_PHONE.replace(/\s/g, '')}`} className="hidden lg:flex items-center gap-2">
              <Phone className="w-6 h-6 text-primary" />
              <span className="text-xs leading-tight">
                <span className="block text-body">Besoin d&apos;aide ?</span>
                <span className="block font-semibold text-foreground">{CONTACT_PHONE}</span>
              </span>
            </a>

            <Link href="/connexion" className="hidden sm:flex items-center gap-2">
              <User className="w-6 h-6 text-primary" />
              <span className="text-xs leading-tight">
                <span className="block text-body">Mon compte</span>
                <span className="block font-semibold text-foreground">Connexion</span>
              </span>
            </Link>

            <Link href="/panier" className="flex items-center gap-2 relative">
              <span className="relative">
                <ShoppingCart className="w-6 h-6 text-primary" />
                {totalItems > 0 && (
                  <span className="absolute -top-2 -right-2 min-w-4.5 h-4.5 px-1 bg-discount text-white text-[10px] font-semibold rounded-full flex items-center justify-center">
                    {totalItems > 99 ? '99+' : totalItems}
                  </span>
                )}
              </span>
              <span className="hidden sm:block text-xs leading-tight">
                <span className="block text-body">Panier</span>
                <span className="block font-semibold text-foreground">{total.toLocaleString('fr-FR')} FCFA</span>
              </span>
            </Link>
          </div>
        </div>
      </div>

      <div className="sticky top-0 z-40">
        <MainNav />
      </div>
    </header>
  );
};

export default Header;
