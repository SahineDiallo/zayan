'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import debounce from 'lodash/debounce';
import { Search } from 'lucide-react';
import { useSearchSuggestions } from '@/src/hooks/useSearchSuggestions';
import { VendorLogo } from '@/src/components/shop/VendorMedia';
import { cn } from '@/src/lib/utils';
import { shopUrl } from '@/src/lib/shopUrl';

interface SearchInputWithSuggestionsProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (query: string) => void;
  className?: string;
  placeholder?: string;
  /** Fired on any suggestion-click navigation (not the full-search submit,
   * which the caller's own onSubmit already handles) — e.g. MobileMenu uses
   * this to close its slide-out sheet when a suggestion is picked. */
  onNavigate?: () => void;
}

const formatFCFA = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;

const SearchInputWithSuggestions = ({
  value,
  onChange,
  onSubmit,
  className,
  placeholder = 'Rechercher des produits...',
  onNavigate,
}: SearchInputWithSuggestionsProps) => {
  const router = useRouter();
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const anchorRef = useRef<HTMLInputElement>(null);
  // A Radix Dialog (e.g. MobileMenu's slide-out Sheet) marks everything
  // outside its own DOM subtree inert while open — since Popover.Portal
  // defaults to rendering into document.body, a search box nested inside
  // such a dialog would portal its suggestions dropdown OUTSIDE the dialog
  // and have it silently blocked from receiving clicks. Portaling into the
  // nearest dialog instead (when there is one) keeps it a real descendant.
  const [portalContainer, setPortalContainer] = useState<HTMLElement | undefined>(undefined);
  useEffect(() => {
    setPortalContainer((anchorRef.current?.closest('[role="dialog"]') as HTMLElement | null) ?? undefined);
  }, []);

  const debouncedSetQuery = useMemo(() => debounce((q: string) => setDebouncedQuery(q), 300), []);
  useEffect(() => () => debouncedSetQuery.cancel(), [debouncedSetQuery]);

  const { products, categories, vendors, hasQuery } = useSearchSuggestions(debouncedQuery);
  const isOpen = isFocused && hasQuery && value.trim().length >= 2;

  // Flattened so ArrowUp/Down + Enter can move through categories, shops,
  // then products as one continuous list, matching how the dropdown renders them.
  const rows = useMemo(
    () => [
      ...categories.map((c) => ({ type: 'category' as const, item: c })),
      ...vendors.map((v) => ({ type: 'vendor' as const, item: v })),
      ...products.map((p) => ({ type: 'product' as const, item: p })),
    ],
    [categories, vendors, products]
  );

  useEffect(() => setActiveIndex(-1), [debouncedQuery]);

  // Navigate before touching isFocused/Radix's open state — closing the
  // popover first was racing with the click's own completion (Radix's
  // dismiss layer would occasionally unmount the button between mousedown
  // and mouseup, silently swallowing the click) since the whole tree is
  // about to unmount via the route change anyway.
  const goToCategory = useCallback(
    (slug: string) => {
      // /boutique (app/boutique/page.tsx) only ever reads the plural
      // `categories` param (comma-separated slugs) — it doesn't look at a
      // singular `category` at all, even though the backend accepts both.
      router.push(`/boutique?categories=${encodeURIComponent(slug)}`);
      onNavigate?.();
      setIsFocused(false);
    },
    [router, onNavigate]
  );

  const goToProduct = useCallback(
    (slug: string) => {
      router.push(`/produits/${slug}`);
      onNavigate?.();
      setIsFocused(false);
    },
    [router, onNavigate]
  );

  const goToVendor = useCallback(
    (slug: string) => {
      router.push(shopUrl(slug));
      onNavigate?.();
      setIsFocused(false);
    },
    [router, onNavigate]
  );

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange(e.target.value);
    debouncedSetQuery(e.target.value);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsFocused(false);
      (e.target as HTMLInputElement).blur();
      return;
    }
    if (!isOpen || rows.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % rows.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + rows.length) % rows.length);
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      e.preventDefault();
      const row = rows[activeIndex];
      if (row.type === 'category') goToCategory(row.item.slug);
      else if (row.type === 'vendor') goToVendor(row.item.slug);
      else goToProduct(row.item.slug);
    }
  };

  return (
    <PopoverPrimitive.Root open={isOpen}>
      <PopoverPrimitive.Anchor asChild>
        <input
          ref={anchorRef}
          type="text"
          value={value}
          onChange={handleChange}
          onFocus={() => setIsFocused(true)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={className}
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
        />
      </PopoverPrimitive.Anchor>

      <PopoverPrimitive.Portal container={portalContainer}>
        <PopoverPrimitive.Content
          // Portaled to <body>, same fix already proven for Select/DateField
          // in this same header area — a plain position:absolute div nested
          // in the header rendered BELOW the sticky nav bar's compositing
          // layer despite a higher z-index (confirmed via real click
          // hit-testing, not just visually), so this can't be a local
          // position:absolute overlay.
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={() => setIsFocused(false)}
          align="start"
          sideOffset={4}
          className="z-50 bg-white border border-[#e0e0e0] rounded-[5px] shadow-lg overflow-hidden max-h-[70vh] overflow-y-auto w-[var(--radix-popover-trigger-width)]"
        >
          {categories.length === 0 && vendors.length === 0 && products.length === 0 ? (
            <p className="px-4 py-6 text-sm text-body text-center">Aucun résultat</p>
          ) : (
            <>
              {categories.length > 0 && (
                <div className="p-2 border-b border-[#f0f0f0]">
                  <p className="px-2 py-1 text-xs font-semibold text-body uppercase tracking-wide">Catégories</p>
                  <div className="flex flex-wrap gap-1.5 px-2 pb-1">
                    {categories.map((c, i) => (
                      <button
                        key={c.slug}
                        type="button"
                        onClick={() => goToCategory(c.slug)}
                        className={cn(
                          'text-xs font-medium px-2.5 py-1.5 rounded-[3px] border border-[#e0e0e0] transition-colors',
                          activeIndex === i ? 'bg-primary/10 border-primary/60' : 'hover:bg-primary/10'
                        )}
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {vendors.length > 0 && (
                <div className="p-2 border-b border-[#f0f0f0]">
                  <p className="px-2 py-1 text-xs font-semibold text-body uppercase tracking-wide">Boutiques</p>
                  <div className="flex flex-wrap gap-1.5 px-2 pb-1">
                    {vendors.map((v, i) => {
                      const rowIndex = categories.length + i;
                      return (
                        <button
                          key={v.slug}
                          type="button"
                          onClick={() => goToVendor(v.slug)}
                          className={cn(
                            'flex items-center gap-1.5 text-xs font-medium pl-1.5 pr-2.5 py-1.5 rounded-[3px] border border-[#e0e0e0] transition-colors',
                            activeIndex === rowIndex ? 'bg-primary/10 border-primary/60' : 'hover:bg-primary/10'
                          )}
                        >
                          <VendorLogo src={v.logo} name={v.name} className="w-5 h-5 shrink-0" sizePx={20} />
                          {v.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {products.length > 0 && (
                <div className="p-2">
                  <p className="px-2 py-1 text-xs font-semibold text-body uppercase tracking-wide">Produits</p>
                  {products.map((p, i) => {
                    const rowIndex = categories.length + vendors.length + i;
                    return (
                      <button
                        key={p.slug}
                        type="button"
                        onClick={() => goToProduct(p.slug)}
                        className={cn(
                          'w-full flex items-center gap-3 px-2 py-2 rounded-[3px] text-left transition-colors',
                          activeIndex === rowIndex ? 'bg-primary/10' : 'hover:bg-primary/10'
                        )}
                      >
                        {p.image && (
                          <span className="relative w-9 h-9 shrink-0 rounded-[3px] overflow-hidden bg-[#f5f5f5]">
                            <Image src={p.image} alt={p.name} fill sizes="36px" className="object-cover" />
                          </span>
                        )}
                        <span className="flex-1 min-w-0 truncate text-sm text-foreground">{p.name}</span>
                        <span className="shrink-0 text-sm font-semibold text-foreground">{formatFCFA(p.min_price)}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  onSubmit(value);
                  setIsFocused(false);
                }}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-primary border-t border-[#f0f0f0] hover:bg-primary/5 transition-colors"
              >
                <Search className="w-3.5 h-3.5" />
                Voir tous les résultats pour « {value.trim()} »
              </button>
            </>
          )}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
};

export default SearchInputWithSuggestions;
