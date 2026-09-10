import HeroSection from "../components/home/HeroSection";
import TrustBadges from "../components/home/TrustBadges";
import ProductCarousel from "../components/home/ProductCarousel";
import PromoBannerStrip from "../components/home/PromoBannerStrip";
import ShopByDiscounts from "../components/home/ShopByDiscounts";
import PopularCategories from "../components/home/PopularCategories";
import LatestNews from "../components/home/LatestNews";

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
      <TrustBadges />
      <ProductCarousel title="Meilleures ventes" categoryTabs={categoryTabs} />
      <PromoBannerStrip />
      <ShopByDiscounts />
      <PopularCategories />
      <ProductCarousel title="Nouveautés" sortBy="newest" categoryTabs={categoryTabs} />
      <LatestNews />
    </>
  );
};

export default Index;
