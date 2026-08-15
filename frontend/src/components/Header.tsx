// app/components/Header.tsx
'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { useCart } from '@/src/hooks/useCart';

const Header = () => {
  const pathname = usePathname();
  const isBoutiquePage = pathname === '/boutique';

  const [isScrolled, setIsScrolled] = useState(false);
  const [isHeaderVisible, setIsHeaderVisible] = useState(true);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isMobile, setIsMobile] = useState(false);

  // Use the cart hook - no API calls, just Redux Persist
  const { itemCount: totalItems } = useCart();

  const router = useRouter();
  const lastScrollY = useRef(0);
  const scrollThreshold = 100;

  useEffect(() => {
    const checkIfMobile = () => setIsMobile(window.innerWidth < 768);
    checkIfMobile();
    window.addEventListener('resize', checkIfMobile);
    return () => window.removeEventListener('resize', checkIfMobile);
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      setIsScrolled(currentScrollY > 20);
      
      if (!isMobile) {
        if (currentScrollY > lastScrollY.current) {
          if (currentScrollY > scrollThreshold && isHeaderVisible) {
            setIsHeaderVisible(false);
          }
        } else {
          if (currentScrollY < scrollThreshold || !isHeaderVisible) {
            setIsHeaderVisible(true);
          }
        }
      }
      lastScrollY.current = currentScrollY;
    };

    let ticking = false;
    const throttledHandleScroll = () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          handleScroll();
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', throttledHandleScroll, { passive: true });
    return () => window.removeEventListener('scroll', throttledHandleScroll);
  }, [isHeaderVisible, isMobile]);

  const navLinks = [
    { name: 'Boutique', href: '/boutique' },
    { name: 'Soins Cheveux & Corps', href: '/boutique/produits-cheveux' },
    { name: 'Rafraîchir Votre Routine', href: '/rafraichir-routine' },
    { name: 'Meilleures Ventes', href: '/meilleures-ventes' },
    { name: 'Créer Votre Gamme', href: '/creer-ensemble' },
  ];

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/boutique?search=${encodeURIComponent(searchQuery)}`);
      setIsSearchOpen(false);
    }
  };

  const headerHeight = 'calc(4.5rem + 1px)';

  return (
    <>
      {/* Promo Banner */}
      <div className="bg-foreground text-background py-2 px-4 overflow-hidden">
        <div className="container mx-auto flex items-center justify-center">
          <div className="flex items-center gap-8 text-xs md:text-sm whitespace-nowrap">
            <span className="animate-marquee">
              🎁 -20% sur votre première commande • Livraison offerte dès 5000 CFA • 🎁 -20% sur votre première commande • Livraison offerte dès 5000 CFA
            </span>
          </div>
        </div>
      </div>

      {/* Main Header */}
      <motion.header
        initial={{ y: 0 }}
        animate={{ 
          y: isMobile ? 0 : (isHeaderVisible ? 0 : -150)
        }}
        transition={{ 
          duration: isMobile ? 0 : 0.5, 
          ease: [0.25, 0.46, 0.45, 0.94]
        }}
        className={`${isMobile ? 'sticky' : 'fixed'} top-0 left-0 right-0 z-50 transition-colors duration-300 ${
          isBoutiquePage 
            ? 'bg-black/95 text-white border-b border-white/10' 
            : 'bg-background'
        } ${isScrolled && !isBoutiquePage ? 'shadow-md' : ''}`}
      >
        <div className="container max-w-8xl mx-auto px-4">
          
          {/* Row 1 */}
          <div className="flex items-center justify-between h-18 border-b-[#dcdcdc] border-b-[1.8px] border-opacity-0">
            
            <div className="flex items-center gap-3 md:gap-4">
              <button
                onClick={() => setIsMobileMenuOpen(true)}
                className="p-2 hover:bg-white/10 rounded-full transition-colors"
                aria-label="Menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <button
                onClick={() => setIsSearchOpen(true)}
                className="p-2 hover:bg-white/10 rounded-full transition-colors"
                aria-label="Rechercher"
              >
                <Search className="w-5 h-5" />
              </button>
            </div>

            <Link href="/" className="relative h-8.3 sm:h-8.6 md:h-9.5 w-auto">
              <Image 
                src="/ZAYAAN.png" 
                alt="ZAYAAN Logo" 
                width={150} 
                height={48}
                sizes="(max-width: 640px) 120px, (max-width: 768px) 70px, 80px"
                className={`
                  object-contain 
                  transition-all 
                  duration-300 
                  w-auto 
                  h-full
                  ${isBoutiquePage ? 'brightness-0 invert' : ''}
                `}
                priority
              />
            </Link>

            <div className="flex items-center gap-2 md:gap-4">
              {/* <Link
                href="/compte"
                className="p-2 hover:bg-white/10 rounded-full transition-colors"
                aria-label="Mon compte"
              >
                <User className="w-5 h-5" />
              </Link> */}
              
              {/* Cart Link - No sync indicators, just the count from Redux Persist */}
              <Link
                href="/panier"
                className="p-2 hover:bg-white/10 rounded-full transition-colors relative group"
                aria-label="Panier"
              >
                {/* Cart icon */}
                <ShoppingBag className="w-5 h-5" />
                
                {/* Cart count badge - instant, no API calls */}
                {totalItems > 0 && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="absolute -top-0.5 -right-0.5 min-w-4.5 h-4.5 px-1 
                               bg-accent text-accent-foreground text-[10px] font-medium 
                               rounded-full flex items-center justify-center"
                  >
                    {totalItems > 99 ? '99+' : totalItems}
                  </motion.span>
                )}

                {/* Tooltip on hover */}
                <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 bg-foreground text-background 
                               text-xs py-1 px-2 rounded opacity-0 group-hover:opacity-100 
                               transition-opacity whitespace-nowrap pointer-events-none">
                  {totalItems === 0 ? 'Panier vide' : `${totalItems} article${totalItems > 1 ? 's' : ''}`}
                </span>
              </Link>
            </div>
          </div>

          {/* Row 2 */}
          <nav className="hidden md:flex justify-center items-center h-14">
            <ul className="flex items-center gap-6 md:gap-8 text-sm font-medium">
              {navLinks.map((link) => (
                <li key={link.name}>
                  <Link
                    href={link.href}
                    className={`whitespace-nowrap link-underline text-base transition-colors ${
                      isBoutiquePage 
                        ? 'text-white hover:text-white/70 font-extralight' 
                        : 'text-foreground hover:text-primary font-normal'
                    }`}
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </motion.header>

      {!isMobile && <div style={{ height: headerHeight }} />}

      {/* Mobile Menu Overlay */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-foreground/20 backdrop-blur-sm z-50"
              onClick={() => setIsMobileMenuOpen(false)}
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed left-0 top-0 bottom-0 w-80 max-w-[85vw] bg-background z-50 shadow-hover overflow-y-auto"
            >
              <div className="flex items-center justify-between p-4 border-b">
                <span className="font-serif text-xl font-semibold">Menu</span>
                <button
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="p-2 hover:bg-muted rounded-full transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              {/* Cart summary in mobile menu - instant from Redux Persist */}
              <div className="p-4 bg-muted/30 border-b">
                <Link
                  href="/panier"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center justify-between p-3 bg-background rounded-lg hover:shadow-sm transition-shadow"
                >
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <ShoppingBag className="w-5 h-5" />
                      {totalItems > 0 && (
                        <span className="absolute -top-2 -right-2 w-4 h-4 bg-accent text-accent-foreground text-[10px] font-medium rounded-full flex items-center justify-center">
                          {totalItems > 99 ? '99+' : totalItems}
                        </span>
                      )}
                    </div>
                    <div>
                      <p className="font-medium">Voir le panier</p>
                      {totalItems > 0 && (
                        <p className="text-xs text-muted-foreground">
                          {totalItems} article{totalItems > 1 ? 's' : ''}
                        </p>
                      )}
                    </div>
                  </div>
                </Link>
              </div>

              <nav className="p-4">
                {navLinks.map((link, index) => (
                  <motion.div
                    key={link.name}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.05 }}
                  >
                    <Link
                      href={link.href}
                      className="block py-3 text-lg font-medium border-b border-border hover:text-primary transition-colors"
                      onClick={() => setIsMobileMenuOpen(false)}
                    >
                      {link.name}
                    </Link>
                  </motion.div>
                ))}
              </nav>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Search Overlay */}
      <AnimatePresence>
        {isSearchOpen && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed inset-0 bg-background z-50"
          >
            <div className="container mx-auto px-4 py-8">
              <form onSubmit={handleSearch} className="flex items-center gap-4 mb-8">
                <div className="flex-1 relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="Rechercher des produits..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-12 pr-4 py-4 text-lg bg-muted rounded-full outline-none focus:ring-2 focus:ring-primary transition-all"
                    autoFocus
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setIsSearchOpen(false)}
                  className="p-3 hover:bg-muted rounded-full transition-colors"
                >
                  <X className="w-6 h-6" />
                </button>
              </form>
              
              {/* Cart quick info in search overlay - instant from Redux Persist */}
              {totalItems > 0 && (
                <div className="text-center mb-6 p-3 bg-accent/10 rounded-lg">
                  <Link
                    href="/panier"
                    onClick={() => setIsSearchOpen(false)}
                    className="inline-flex items-center gap-2 text-accent-foreground hover:underline"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>Vous avez {totalItems} article{totalItems > 1 ? 's' : ''} dans votre panier</span>
                  </Link>
                </div>
              )}

              <div className="text-center text-muted-foreground">
                <p className="text-sm">Recherches populaires</p>
                <div className="flex flex-wrap justify-center gap-2 mt-4">
                  {['Sérum', 'Crème', 'Soja fermenté', 'Centella'].map((term) => (
                    <Link
                      key={term}
                      href={`/boutique?search=${encodeURIComponent(term)}`}
                      onClick={() => setIsSearchOpen(false)}
                      className="px-4 py-2 bg-muted rounded-full text-sm hover:bg-secondary transition-colors"
                    >
                      {term}
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default Header;