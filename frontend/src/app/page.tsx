import HeroSection from "../components/home/HeroSection";
import TopSellingSection from "../components/home/TopSellingSection";
import PopularCategoriesCircles from "../components/home/PopularCategoriesCircles";
import ShopByDiscountsSection from "../components/home/ShopByDiscountsSection";
import ProductCarousel from "../components/home/ProductCarousel";
import PromoBannerStrip from "../components/home/PromoBannerStrip";
import ShopByDiscounts from "../components/home/ShopByDiscounts";

const categoryTabs = [
  { label: "Sérum", href: "/boutique?categories=serums-visage" },
  { label: "Fond de teint", href: "/boutique?categories=fond-de-teint" },
  { label: "Anti-cernes", href: "/boutique?categories=correcteurs" },
  { label: "Hydratant", href: "/boutique?categories=cremes-hydratantes" },
];

const Index = () => {
  return (
    <>
      <HeroSection />
      <TopSellingSection />
      <PopularCategoriesCircles />
      <ShopByDiscountsSection />
      <ProductCarousel title="Meilleures ventes" categoryTabs={categoryTabs} />
      <PromoBannerStrip />
      <ShopByDiscounts />
    </>
  );
};

export default Index;
