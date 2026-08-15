import { ChevronDown } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/src/components/ui/dropdown-menu';
import { useAppDispatch, useAppSelector } from '@/src/store/hook';
import { setSortBy, setViewCount } from '@/src/store/slices/shopSlice';

const sortOptions = [
  { value: 'featured', label: 'En vedette' },
  { value: 'price-asc', label: 'Prix croissant' },
  { value: 'price-desc', label: 'Prix décroissant' },
  { value: 'newest', label: 'Nouveautés' },
  { value: 'rating', label: 'Meilleures notes' },
] as const;

const viewOptions = [24, 48, 96];

const ShopFilters = () => {
  const dispatch = useAppDispatch();
  const { filters, totalItems } = useAppSelector((state) => state.shop);

  const currentSortLabel =
    sortOptions.find((opt) => opt.value === filters.sortBy)?.label || 'En vedette';

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 py-4 border-b border-border">
      {/* Left side - Filter dropdowns */}
      <div className="flex items-center gap-4">
        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-1.5 text-sm font-medium hover:text-muted-foreground transition-colors">
            Marque
            <span className="text-muted-foreground">—</span>
            <ChevronDown className="w-4 h-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48 bg-background border border-border">
            <DropdownMenuItem>Toutes les marques</DropdownMenuItem>
            <DropdownMenuItem>Mixsoon</DropdownMenuItem>
            <DropdownMenuItem>Beauty of Joseon</DropdownMenuItem>
            <DropdownMenuItem>COSRX</DropdownMenuItem>
            <DropdownMenuItem>Klairs</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-1.5 text-sm font-medium hover:text-muted-foreground transition-colors">
            Prix
            <span className="text-muted-foreground">—</span>
            <ChevronDown className="w-4 h-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48 bg-background border border-border">
            <DropdownMenuItem>Tous les prix</DropdownMenuItem>
            <DropdownMenuItem>Moins de 20€</DropdownMenuItem>
            <DropdownMenuItem>20€ - 40€</DropdownMenuItem>
            <DropdownMenuItem>40€ - 60€</DropdownMenuItem>
            <DropdownMenuItem>Plus de 60€</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-1.5 text-sm font-medium hover:text-muted-foreground transition-colors">
            Plus de filtres
            <span className="text-muted-foreground">—</span>
            <ChevronDown className="w-4 h-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48 bg-background border border-border">
            <DropdownMenuItem>Nouveautés</DropdownMenuItem>
            <DropdownMenuItem>Best-sellers</DropdownMenuItem>
            <DropdownMenuItem>En promotion</DropdownMenuItem>
            <DropdownMenuItem>Produits vegan</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Right side - Item count, sort, view */}
      <div className="flex items-center gap-6">
        <span className="text-sm text-muted-foreground">
          {totalItems} ARTICLES
        </span>

        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-1.5 text-sm hover:text-muted-foreground transition-colors">
            Trier par {currentSortLabel}
            <ChevronDown className="w-4 h-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48 bg-background border border-border">
            {sortOptions.map((option) => (
              <DropdownMenuItem
                key={option.value}
                onClick={() => dispatch(setSortBy(option.value))}
                className={filters.sortBy === option.value ? 'font-medium' : ''}
              >
                {option.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-1.5 text-sm hover:text-muted-foreground transition-colors">
            Voir {filters.viewCount}
            <ChevronDown className="w-4 h-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="bg-background border border-border">
            {viewOptions.map((count) => (
              <DropdownMenuItem
                key={count}
                onClick={() => dispatch(setViewCount(count))}
                className={filters.viewCount === count ? 'font-medium' : ''}
              >
                {count}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
};

export default ShopFilters;
