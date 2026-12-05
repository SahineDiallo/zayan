'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, ChevronLeft, ChevronRight, Menu, Phone, Search, Store } from 'lucide-react';
import { Sheet, SheetClose, SheetContent, SheetTitle } from '@/src/components/ui/sheet';
import { navLinks, type NavLink } from '@/src/data/navigation';
import SearchInputWithSuggestions from '@/src/components/search/SearchInputWithSuggestions';
import { useSession } from '@/src/hooks/useSession';
import TopOffersDrawer from './TopOffersDrawer';
import { appUrl } from '@/src/lib/shopUrl';

const CONTACT_PHONE = '+221 78 821 02 21';

// Same drill-down language as the category filters: a bold chevron swipes the
// panel over to that item's dropdown content; a back arrow + its name return
// you to the root list. Selecting a link never changes the level on its own.
const variants = {
  enter: (direction: number) => ({ x: direction > 0 ? '30%' : '-30%', opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (direction: number) => ({ x: direction > 0 ? '-30%' : '30%', opacity: 0 }),
};

const MobileMenu = () => {
  const [open, setOpen] = useState(false);
  const [openItem, setOpenItem] = useState<NavLink | null>(null);
  const [direction, setDirection] = useState(1);
  const [panelHeight, setPanelHeight] = useState<number>();
  const measureRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [offersOpen, setOffersOpen] = useState(false);
  const router = useRouter();
  const { isAuthenticated } = useSession();

  useLayoutEffect(() => {
    if (measureRef.current) setPanelHeight(measureRef.current.offsetHeight);
  }, [openItem]);

  const handleSheetOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setOpenItem(null); // start back at the root list next time it opens
  };

  const openDropdown = (link: NavLink) => {
    setDirection(1);
    setOpenItem(link);
  };

  const closeDropdown = () => {
    setDirection(-1);
    setOpenItem(null);
  };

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
    <Sheet open={open} onOpenChange={handleSheetOpenChange}>
      <button
        onClick={() => setOpen(true)}
        aria-label="Ouvrir le menu"
        className="md:hidden p-1 -ml-1 text-foreground"
      >
        <Menu className="w-6 h-6" />
      </button>

      <SheetContent
        side="left"
        className="w-[85vw] max-w-sm p-0 flex flex-col gap-0"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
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
          {openItem && (
            <button
              type="button"
              onClick={closeDropdown}
              className="flex w-full items-center gap-1 border-b border-[#f0f0f0] px-4 py-3 text-left text-sm font-semibold text-foreground transition-colors hover:text-primary"
            >
              <ChevronLeft className="h-4 w-4 shrink-0" />
              <span className="truncate">{openItem.name}</span>
            </button>
          )}

          <motion.div
            animate={{ height: panelHeight ?? 'auto' }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
            className="relative overflow-hidden"
          >
            <AnimatePresence initial={false} custom={direction} mode="popLayout">
              <motion.div
                key={openItem?.name ?? 'root'}
                custom={direction}
                variants={variants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
              >
                <div ref={measureRef}>
                  {openItem ? (
                    <div className="px-4 py-4 space-y-4">
                      {openItem.dropdown!.map((column) => (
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
                  ) : (
                    <ul>
                      {navLinks.map((link) => (
                        <li key={link.name} className="border-b border-[#f0f0f0] transition-colors hover:bg-black/[0.03]">
                          {link.dropdown ? (
                            <button
                              type="button"
                              onClick={() => openDropdown(link)}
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
                              <ChevronRight className="w-4 h-4 text-foreground shrink-0" strokeWidth={2.5} />
                            </button>
                          ) : (
                            <SheetClose asChild>
                              <Link href={link.href} className="block px-4 py-3 text-sm font-semibold text-foreground">
                                {link.name}
                              </Link>
                            </SheetClose>
                          )}
                        </li>
                      ))}
                      <li className="border-b border-[#f0f0f0] transition-colors hover:bg-black/[0.03]">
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
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          </motion.div>
        </nav>

        <div className="border-t border-[#eee] p-4 space-y-3">
          <SheetClose asChild>
            <Link
              href={isAuthenticated ? appUrl('/vendeur') : 'https://marchands.zayan-sn.com'}
              className="flex items-center justify-center gap-2 rounded-md bg-rose-brand hover:bg-rose-brand-dark px-4 py-2.5 text-sm font-semibold text-white transition-colors"
            >
              <Store className="w-4 h-4" />
              {isAuthenticated ? 'Ma boutique' : 'Vendre sur Zayan'}
            </Link>
          </SheetClose>
          {!isAuthenticated && (
            <SheetClose asChild>
              <Link
                href={appUrl('/connexion')}
                className="flex items-center justify-center gap-2 rounded-md border border-[#e0e0e0] px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-rose-brand"
              >
                Se connecter
              </Link>
            </SheetClose>
          )}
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
