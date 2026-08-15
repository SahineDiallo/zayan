// src/utils/urlBuilder.ts

interface FilterParams {
  search?: string;
  priceRange?: [number, number];
  categories?: string[];      // Main categories filter (if multiple level 1 categories selected)
  subcategories?: string[];   // Subcategories filter
  sortBy?: 'featured' | 'price-asc' | 'price-desc' | 'newest' | 'rating';
  page?: number;
  page_size?: number;
}

/**
 * Build URL for a Level 1 category page with optional filters
 * Format: /boutique/{level1-category}/{filters}/
 */
export const buildCategoryUrl = (
  level1Category: string,
  filters: Partial<FilterParams> = {}
): string => {
  const parts: string[] = ['/boutique', level1Category];
  
  // 1. Subcategories filter (multiple selection)
  if (filters.subcategories && filters.subcategories.length > 0) {
    const subcategoriesPart = filters.subcategories.join('+');
    parts.push(subcategoriesPart);
  }
  
  // 2. Additional categories filter (if selecting multiple level 1 categories)
  if (filters.categories && filters.categories.length > 0) {
    const categoriesPart = filters.categories.join('+');
    parts.push(`categories-${categoriesPart}`);
  }
  
  // 3. Price range
  if (filters.priceRange && 
      (filters.priceRange[0] > 0 || filters.priceRange[1] < 200)) {
    const [min, max] = filters.priceRange;
    parts.push(`prix-${min}-${max}`);
  }
  
  // 4. Sort
  if (filters.sortBy && filters.sortBy !== 'featured') {
    const sortMap = {
      'price-asc': 'prix-croissant',
      'price-desc': 'prix-decroit',
      'newest': 'nouveautes',
      'rating': 'meilleurs-notes'
    };
    parts.push(`tri-${sortMap[filters.sortBy]}`);
  }
  
  // 5. Search
  if (filters.search && filters.search.trim()) {
    const searchSlug = filters.search
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .substring(0, 50); // Limit length
    parts.push(`recherche-${searchSlug}`);
  }
  
  // 6. Page number (except page 1)
  if (filters.page && filters.page > 1) {
    parts.push(`page-${filters.page}`);
  }
  
  return parts.join('/') + '/';
};

/**
 * Parse URL back to category and filters
 */
export const parseCategoryUrl = (url: string): {
  level1Category: string;
  filters: Partial<FilterParams>;
} => {
  const parts = url.split('/').filter(part => part.length > 0);
  const filters: Partial<FilterParams> = {
    subcategories: [],
    categories: []
  };
  
  let level1Category = '';
  
  // Extract level 1 category (position 1 after 'boutique')
  if (parts[0] === 'boutique' && parts.length > 1) {
    level1Category = parts[1];
    
    // Parse remaining parts as filters
    for (let i = 2; i < parts.length; i++) {
      const part = parts[i];
      
      // Subcategories (simple slugs with + separator)
      if (part.includes('+') && !part.startsWith('categories-') && 
          !part.startsWith('prix-') && !part.startsWith('tri-') && 
          !part.startsWith('recherche-') && !part.startsWith('page-')) {
        filters.subcategories = part.split('+');
      }
      
      // Additional categories filter
      else if (part.startsWith('categories-')) {
        const categoriesStr = part.replace('categories-', '');
        filters.categories = categoriesStr.split('+');
      }
      
      // Price range
      else if (part.startsWith('prix-')) {
        const priceParts = part.replace('prix-', '').split('-');
        if (priceParts.length === 2) {
          filters.priceRange = [
            parseInt(priceParts[0]) || 0,
            parseInt(priceParts[1]) || 200
          ];
        }
      }
      
      // Sort
      else if (part.startsWith('tri-')) {
        const sortValue = part.replace('tri-', '');
        const reverseMap = {
          'prix-croissant': 'price-asc',
          'prix-decroit': 'price-desc',
          'nouveautes': 'newest',
          'meilleurs-notes': 'rating'
        };
        filters.sortBy = reverseMap[sortValue] as FilterParams['sortBy'];
      }
      
      // Search
      else if (part.startsWith('recherche-')) {
        filters.search = part.replace('recherche-', '').replace(/-/g, ' ');
      }
      
      // Page
      else if (part.startsWith('page-')) {
        filters.page = parseInt(part.replace('page-', '')) || 1;
      }
    }
  }
  
  return { level1Category, filters };
};

/**
 * Generate API query string for current state
 */
export const buildApiQueryString = (
  level1Category: string,
  filters: Partial<FilterParams>
): string => {
  const params = new URLSearchParams();
  
  // Always include the base level 1 category
  params.append('category', level1Category);
  
  if (filters.page) {
    params.append('page', filters.page.toString());
  }
  
  if (filters.page_size) {
    params.append('page_size', filters.page_size.toString());
  }
  
  // Additional categories (if filtering across multiple level 1 categories)
  if (filters.categories && filters.categories.length > 0) {
    params.append('categories', filters.categories.join(','));
  }
  
  // Subcategories within the current level 1 category
  if (filters.subcategories && filters.subcategories.length > 0) {
    params.append('subcategories', filters.subcategories.join(','));
  }
  
  if (filters.search) {
    params.append('search', filters.search);
  }
  
  if (filters.priceRange) {
    const [min, max] = filters.priceRange;
    if (min > 0) params.append('min_price', min.toString());
    if (max < 200) params.append('max_price', max.toString());
  }
  
  if (filters.sortBy && filters.sortBy !== 'featured') {
    const orderingMap = {
      'price-asc': 'price',
      'price-desc': '-price',
      'newest': '-created_at',
      'rating': '-rating'
    };
    params.append('ordering', orderingMap[filters.sortBy]);
  }
  
  return params.toString();
};

/**
 * Check if two filter states are equal
 */
export const areFiltersEqual = (
  filters1: Partial<FilterParams>,
  filters2: Partial<FilterParams>
): boolean => {
  const keys = ['search', 'priceRange', 'categories', 'subcategories', 'sortBy', 'page'] as const;
  
  for (const key of keys) {
    if (key === 'priceRange' || key === 'categories' || key === 'subcategories') {
      if (JSON.stringify(filters1[key]) !== JSON.stringify(filters2[key])) {
        return false;
      }
    } else {
      if (filters1[key] !== filters2[key]) {
        return false;
      }
    }
  }
  
  return true;
};