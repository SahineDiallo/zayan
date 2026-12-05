import { SWRConfig } from "swr";
import HeroSection from "../components/home/HeroSection";
import TopSellingSection from "../components/home/TopSellingSection";
import PopularCategoriesCircles from "../components/home/PopularCategoriesCircles";
import ShopByDiscountsSection from "../components/home/ShopByDiscountsSection";
import ProductCarousel from "../components/home/ProductCarousel";
import PromoBannerStrip from "../components/home/PromoBannerStrip";
import ShopByDiscounts from "../components/home/ShopByDiscounts";
import { categoryTreeEntry, productsEntry, swrFallback } from "@/src/lib/marketplaceData";
import { carouselFilters, HOME_PROMO_FILTERS, homeTabFilters } from "@/src/lib/productQuery";

// Préparée par le serveur avec ses produits, puis régénérée au plus toutes
// les 10 minutes (le navigateur, lui, relit les listes à chaque visite).
export const revalidate = 600;

const categoryTabs = [
  { label: "Sérum", href: "/boutique?categories=serums-visage" },
  { label: "Fond de teint", href: "/boutique?categories=fond-de-teint" },
  { label: "Anti-cernes", href: "/boutique?categories=correcteurs" },
  { label: "Hydratant", href: "/boutique?categories=cremes-hydratantes" },
];

const Index = async () => {
  // Les listes qu'affichent les sections au premier rendu (onglet par défaut,
  // tri par défaut du carrousel), sous les clés de leurs hooks.
  const fallback = await swrFallback(
    productsEntry(null, homeTabFilters("featured")),
    productsEntry(null, HOME_PROMO_FILTERS),
    productsEntry(null, carouselFilters()),
    categoryTreeEntry(),
  );

  return (
    <SWRConfig value={{ fallback }}>
      <HeroSection />
      <TopSellingSection />
      <PopularCategoriesCircles />
      <ShopByDiscountsSection />
      <ProductCarousel title="Meilleures ventes" categoryTabs={categoryTabs} />
      <PromoBannerStrip />
      <ShopByDiscounts />
    </SWRConfig>
  );
};

export default Index;
