'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronDown, Menu, Phone, Search, Store } from 'lucide-react';
import { Sheet, SheetClose, SheetContent, SheetTitle } from '@/src/components/ui/sheet';
import { navLinks } from '@/src/data/navigation';
import SearchInputWithSuggestions from '@/src/components/search/SearchInputWithSuggestions';
import { useSession } from '@/src/hooks/useSession';
import TopOffersDrawer from './TopOffersDrawer';

const CONTACT_PHONE = '+221 78 821 02 21';

const MobileMenu = () => {
  const [open, setOpen] = useState(false);
  const [openItem, setOpenItem] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [offersOpen, setOffersOpen] = useState(false);
  const router = useRouter();
  const { isAuthenticated } = useSession();

  const submitSearch = (query: string) => {
    if (query.trim()) {
      setOpen(false);
      router.push(`/boutique?search=${encodeURIComponent(query)}`);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    submitSearch(searchQuery);
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <button
        onClick={() => setOpen(true)}
        aria-label="Ouvrir le menu"
        className="md:hidden p-1 -ml-1 text-foreground"
      >
        <Menu className="w-6 h-6" />
      </button>

      <SheetContent side="left" className="w-[85vw] max-w-sm p-0 flex flex-col gap-0">
        <SheetTitle className="sr-only">Menu</SheetTitle>

        <div className="p-4 border-b border-[#eee]">
          <Image src="/zayan_logo.png" alt="Zayan" width={120} height={32} className="object-contain h-7 w-auto" />
        </div>

        <form onSubmit={handleSearch} className="flex items-center border border-[#ddd] rounded-md overflow-hidden m-4">
          <SearchInputWithSuggestions
            value={searchQuery}
            onChange={setSearchQuery}
            onSubmit={submitSearch}
            onNavigate={() => setOpen(false)}
            placeholder="Rechercher des produits..."
            className="w-full px-3 py-2.5 text-sm outline-none"
          />
          <button type="submit" aria-label="Rechercher" className="bg-primary px-3 py-2.5">
            <Search className="w-4 h-4 text-white" />
          </button>
        </form>

        <nav className="flex-1 overflow-y-auto">
          <ul>
            {navLinks.map((link) => (
              <li key={link.name} className="border-b border-[#f0f0f0]">
                {link.dropdown ? (
                  <>
                    <button
                      onClick={() => setOpenItem(openItem === link.name ? null : link.name)}
                      className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-foreground"
                    >
                      <span className="flex items-center gap-2">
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
                      </span>
                      <ChevronDown className={`w-4 h-4 text-body transition-transform ${openItem === link.name ? 'rotate-180' : ''}`} />
                    </button>

                    {openItem === link.name && (
                      <div className="px-4 pb-4 space-y-4">
                        {link.dropdown.map((column) => (
                          <div key={column.heading}>
                            <h4 className="text-xs font-bold uppercase tracking-wide text-primary mb-2">{column.heading}</h4>

                            {column.links && (
                              <ul className="space-y-2 pl-2">
                                {column.links.map((item) => (
                                  <li key={item.label}>
                                    <SheetClose asChild>
                                      <Link href={item.href} className="text-sm text-body block">
                                        {item.label}
                                      </Link>
                                    </SheetClose>
                                  </li>
                                ))}
                              </ul>
                            )}

                            {column.categoryItems && (
                              <ul className="grid grid-cols-2 gap-3">
                                {column.categoryItems.map((item) => (
                                  <li key={item.label}>
                                    <SheetClose asChild>
                                      <Link href={item.href} className="flex items-center gap-2">
                                        <span className="relative w-8 h-8 rounded-full overflow-hidden shrink-0 bg-[#f8f8f8]">
                                          <Image src={item.image} alt={item.label} fill sizes="32px" className="object-cover" />
                                        </span>
                                        <span className="text-sm text-body">{item.label}</span>
                                      </Link>
                                    </SheetClose>
                                  </li>
                                ))}
                              </ul>
                            )}

                            {column.productItems && (
                              <ul className="space-y-3">
                                {column.productItems.map((item) => (
                                  <li key={item.label}>
                                    <SheetClose asChild>
                                      <Link href={item.href} className="flex items-center gap-3">
                                        <span className="relative w-9 h-9 rounded overflow-hidden shrink-0 bg-[#f8f8f8]">
                                          <Image src={item.image} alt={item.label} fill sizes="36px" className="object-cover" />
                                        </span>
                                        <span className="min-w-0">
                                          <span className="block text-sm text-body line-clamp-1">{item.label}</span>
                                          <span className="block text-xs font-semibold text-discount">{item.price}</span>
                                        </span>
                                      </Link>
                                    </SheetClose>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <SheetClose asChild>
                    <Link href={link.href} className="block px-4 py-3 text-sm font-semibold text-foreground">
                      {link.name}
                    </Link>
                  </SheetClose>
                )}
              </li>
            ))}
            <li className="border-b border-[#f0f0f0]">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setOffersOpen(true);
                }}
                className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-foreground"
              >
                Top Offers!
                <ChevronDown className="w-4 h-4 text-body -rotate-90" />
              </button>
            </li>
          </ul>
        </nav>

        <div className="border-t border-[#eee] p-4 space-y-3">
          <SheetClose asChild>
            <Link
              href={isAuthenticated ? '/vendeur' : '/devenir-vendeur'}
              className="flex items-center justify-center gap-2 rounded-md bg-rose-brand hover:bg-rose-brand-dark px-4 py-2.5 text-sm font-semibold text-white transition-colors"
            >
              <Store className="w-4 h-4" />
              {isAuthenticated ? 'Ma boutique' : 'Vendre sur Zayan'}
            </Link>
          </SheetClose>
          <a href={`tel:${CONTACT_PHONE.replace(/\s/g, '')}`} className="flex items-center gap-2 text-sm text-body">
            <Phone className="w-4 h-4 text-primary" />
            {CONTACT_PHONE}
          </a>
        </div>
      </SheetContent>
      <TopOffersDrawer open={offersOpen} onOpenChange={setOffersOpen} />
    </Sheet>
  );
};

export default MobileMenu;
