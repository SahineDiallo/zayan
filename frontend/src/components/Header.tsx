'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Heart, Search, ShoppingCart, User } from 'lucide-react';
import { useCart } from '@/src/hooks/useCart';
import TopUtilityBar from './TopUtilityBar';
import MainNav from './MainNav';
import MobileMenu from './MobileMenu';

const categories = [
  'Toutes les catégories',
  'Soins du visage',
  'Maquillage',
  'Cheveux',
  'Parfums',
  'Corps & bain',
];

const Header = () => {
  const { itemCount: totalItems } = useCart();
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
    <>
    <header>
      <TopUtilityBar />

      <div className="bg-white">
        <div className="site-container px-4 h-16 md:h-20 flex items-center justify-between gap-4 md:gap-8">
          <div className="flex items-center gap-3 md:gap-8 min-w-0">
            <MobileMenu />
            <Link href="/" className="shrink-0 border border-foreground px-3 py-1.5 md:px-4 md:py-2 flex items-center">
              <Image src="/zayan_logo.png" alt="Zayan" width={140} height={37} className="object-contain h-5 w-auto md:h-6" priority />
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

          <div className="flex items-center gap-4 md:gap-5 shrink-0">
            <Link href="/connexion" aria-label="Mon compte" className="text-foreground">
              <User className="w-5 h-5 md:w-6 md:h-6" />
            </Link>

            <button type="button" aria-label="Mes favoris" className="relative text-foreground">
              <Heart className="w-5 h-5 md:w-6 md:h-6" />
              <span className="absolute -top-2 -right-2 min-w-4.5 h-4.5 px-1 bg-discount text-white text-[10px] font-semibold rounded-full flex items-center justify-center">
                0
              </span>
            </button>

            <Link href="/panier" aria-label="Panier" className="relative text-foreground">
              <ShoppingCart className="w-5 h-5 md:w-6 md:h-6" />
              {totalItems > 0 && (
                <span className="absolute -top-2 -right-2 min-w-4.5 h-4.5 px-1 bg-discount text-white text-[10px] font-semibold rounded-full flex items-center justify-center">
                  {totalItems > 99 ? '99+' : totalItems}
                </span>
              )}
            </Link>
          </div>
        </div>
      </div>
    </header>

    {/* Deliberately outside <header> (~116px tall): position:sticky only
        stays pinned while its own parent box is in view, and a sticky nav
        nested inside a short header un-sticks itself as soon as the header's
        116px scrolls past. Making body (the full page height) the parent
        instead keeps it stuck for the whole scroll. */}
    <div className="sticky top-0 z-40">
      <MainNav />
    </div>
    </>
  );
};

export default Header;
