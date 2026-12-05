'use client';

import { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Search, ShoppingCart, Store } from 'lucide-react';
import { useCart } from '@/src/hooks/useCart';
import { useSession } from '@/src/hooks/useSession';
import Select from '@/src/components/ui/select';
import SearchInputWithSuggestions from '@/src/components/search/SearchInputWithSuggestions';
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

// Vrai une fois la page reprise en main par le navigateur (faux pendant le
// rendu serveur et l'hydratation). Voir le badge du panier ci-dessous.
const subscribeNothing = () => () => {};
const useHydrated = () => useSyncExternalStore(subscribeNothing, () => true, () => false);

const Header = () => {
  const { itemCount: totalItems } = useCart();
  const hydrated = useHydrated();
  const { isAuthenticated, user } = useSession();
  const isStaff = Boolean(user?.is_staff || user?.role === 'ADMIN');
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState(categories[0]);

  const submitSearch = (query: string) => {
    if (query.trim()) {
      router.push(`/boutique?search=${encodeURIComponent(query)}`);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    submitSearch(searchQuery);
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
            <Select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              wrapperClassName="max-w-[180px] border-r border-[#ddd]"
              className="h-full border-0 rounded-none bg-[#f5f5f5] text-body pl-3 pr-8 py-2.5 hover:bg-[#efefef] focus:border-0"
            >
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </Select>
            <SearchInputWithSuggestions
              value={searchQuery}
              onChange={setSearchQuery}
              onSubmit={submitSearch}
              placeholder="Rechercher des produits..."
              className="w-full px-3 py-2.5 text-sm outline-none"
            />
            <button type="submit" aria-label="Rechercher" className="bg-primary hover:bg-primary-dark transition-colors px-4 py-2.5">
              <Search className="w-4 h-4 text-white" />
            </button>
          </form>

          <div className="flex items-center gap-4 md:gap-5 shrink-0">
            {isStaff && (
              <Link href="/gestion" className="hidden md:block text-sm font-semibold text-rose-brand hover:underline whitespace-nowrap">
                Admin
              </Link>
            )}
            {!isAuthenticated && (
              <Link href="/connexion" className="hidden sm:block text-sm font-semibold text-foreground hover:text-rose-brand transition-colors whitespace-nowrap">
                Se connecter
              </Link>
            )}
            <Link
              href={isAuthenticated ? '/vendeur' : 'https://marchands.zayan-sn.com'}
              className="hidden sm:flex items-center gap-1.5 rounded-md bg-rose-brand hover:bg-rose-brand-dark px-3.5 py-2 text-sm font-semibold text-white transition-colors whitespace-nowrap"
            >
              <Store className="w-4 h-4" />
              {isAuthenticated ? 'Ma boutique' : 'Vendre sur Zayan'}
            </Link>

            <Link
              href="/boutiques"
              className="sm:hidden flex items-center rounded-md bg-rose-brand hover:bg-rose-brand-dark px-3 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              Boutiques
            </Link>

            <Link href="/panier" aria-label="Panier" className="relative text-foreground">
              <ShoppingCart className="w-5 h-5 md:w-6 md:h-6" />
              {/* Le panier est relu depuis le navigateur : sur une page rendue
                  par le serveur (vitrine, voir Providers.tsx), le badge
                  attend l'hydratation pour que les deux rendus concordent. */}
              {hydrated && totalItems > 0 && (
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
