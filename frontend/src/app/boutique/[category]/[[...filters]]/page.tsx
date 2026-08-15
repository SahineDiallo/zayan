// app/boutique/[category]/page.tsx
'use client';

import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { useMemo, useTransition } from 'react';
import BoutiquePageContent from '@/src/components/boutique/BoutiquePageContent';
import { Filters } from '@/src/hooks/useFilteredProducts';

export default function CategoryPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  
  const category = params.category as string;
  
  // Parse filters from URL
  const filters: Filters = useMemo(() => ({
    search: searchParams.get('search') || '',
    page: parseInt(searchParams.get('page') || '1', 10),
    categories: searchParams.getAll('cat'),
    subcategories: searchParams.getAll('sub'),
    minPrice: parseInt(searchParams.get('min') || '0', 10),
    maxPrice: parseInt(searchParams.get('max') || '200', 10),
    sortBy: (searchParams.get('sort') as Filters['sortBy']) || 'featured',
  }), [searchParams]);
  
  const updateFilters = (newFilters: Partial<Filters>) => {
    const params = new URLSearchParams(searchParams.toString());
    
    // Merge new filters
    const merged = { ...filters, ...newFilters };
    
    // Update URL params
    if (merged.search) {
      params.set('search', merged.search);
    } else {
      params.delete('search');
    }
    
    params.set('page', String(merged.page));
    
    // Handle array filters
    params.delete('cat');
    merged.categories.forEach((cat:string) => params.append('cat', cat));
    
    params.delete('sub');
    merged.subcategories.forEach((sub:string) => params.append('sub', sub));
    
    // Price range
    if (merged.minPrice > 0) {
      params.set('min', String(merged.minPrice));
    } else {
      params.delete('min');
    }
    
    if (merged.maxPrice < 200) {
      params.set('max', String(merged.maxPrice));
    } else {
      params.delete('max');
    }
    
    // Sort
    if (merged.sortBy !== 'featured') {
      params.set('sort', merged.sortBy);
    } else {
      params.delete('sort');
    }
    
    const newUrl = `/boutique/${category}?${params.toString()}`;
    
    startTransition(() => {
      router.push(newUrl, { scroll: false });
    });
  };
  
  return (
    <BoutiquePageContent
      category={category}
      filters={filters}
      onFilterChange={updateFilters}
      isPending={isPending}
    />
  );
}