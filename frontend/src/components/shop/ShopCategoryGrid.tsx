import { Product } from '@/src/store/slices/productSlice';
import ShopCategoryCard from './ShopCategoryCard';

interface ShopCategoriesGridProps {
  newProducts: Product[];
  gammeProducts: Product[];
  bestSellers: Product[];
}

const ShopCategoriesGrid = ({ 
  newProducts, 
  gammeProducts, 
  bestSellers 
}: ShopCategoriesGridProps) => {
  const hasAnyProducts = newProducts.length > 0 || gammeProducts.length > 0 || bestSellers.length > 0;

  if (!hasAnyProducts) return null;

  return (
    <section className="relative">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
        {/* Nouveautés Card */}
        {newProducts.length > 0 && (
          <ShopCategoryCard
            title="Nouveautés"
            products={newProducts}
            viewAllLink="/boutique?filter=new"
            viewAllText="Découvrir les nouveautés"
          />
        )}

        {/* Gamme Card */}
        {gammeProducts.length > 0 && (
          <ShopCategoryCard
            title="Nos Gammes"
            products={gammeProducts}
            viewAllLink="/boutique?filter=gamme"
            viewAllText="Explorer nos gammes"
          />
        )}

        {/* Best Sellers Card */}
        {bestSellers.length > 0 && (
          <ShopCategoryCard
            title="Meilleures Ventes"
            products={bestSellers}
            viewAllLink="/boutique?filter=bestsellers"
            viewAllText="Voir les best-sellers"
          />
        )}
      </div>
    </section>
  );
};

export default ShopCategoriesGrid;
