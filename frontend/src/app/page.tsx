import HeroSection from "../components/home/HeroSection";
import ProductCarousel from "../components/home/ProductCarousel";
import PopularCategories from "../components/home/PopularCategories";
import ShopByDiscounts from "../components/home/ShopByDiscounts";
import ShopByDepartments from "../components/home/ShopByDepartments";
import Testimonials from "../components/home/Testimonials";
import LatestNews from "../components/home/LatestNews";
import NewsletterBar from "../components/home/NewsletterBar";
import TrustBadges from "../components/home/TrustBadges";
import { topSellingProducts, highlightProducts } from "../data/homeContent";

const Index = () => {
  return (
    <>
      <HeroSection />
      <ProductCarousel title="Les indispensables de la semaine" eyebrow="Meilleures ventes" products={topSellingProducts} />
      <PopularCategories />
      <ProductCarousel title="Coups de cœur de la semaine" eyebrow="Les mieux notés" products={highlightProducts} />
      <ShopByDiscounts />
      <ShopByDepartments />
      <Testimonials />
      <LatestNews />
      <NewsletterBar />
      <TrustBadges />
    </>
  );
};

export default Index;
