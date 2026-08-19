import HeroSection from "../components/home/HeroSection";
import TrustBadges from "../components/home/TrustBadges";
import ProductCarousel from "../components/home/ProductCarousel";
import PromoBannerStrip from "../components/home/PromoBannerStrip";
import ShopByDiscounts from "../components/home/ShopByDiscounts";
import PopularCategories from "../components/home/PopularCategories";
import LatestNews from "../components/home/LatestNews";
import { topSellingProducts, highlightProducts } from "../data/homeContent";

const categoryTabs = [
  { label: "Sérum", href: "/boutique?categories=serum" },
  { label: "Fond de teint", href: "/boutique?categories=foundation" },
  { label: "Anti-cernes", href: "/boutique?categories=concealer" },
  { label: "Hydratant", href: "/boutique?categories=moisturiser" },
];

const Index = () => {
  return (
    <>
      <HeroSection />
      <TrustBadges />
      <ProductCarousel title="Meilleures ventes" products={topSellingProducts} categoryTabs={categoryTabs} />
      <PromoBannerStrip />
      <ShopByDiscounts />
      <PopularCategories />
      <ProductCarousel title="Nouveautés" products={highlightProducts} categoryTabs={categoryTabs} />
      <LatestNews />
    </>
  );
};

export default Index;
