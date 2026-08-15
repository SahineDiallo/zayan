import BestSellersSection from "../components/BestSellers";
import BundlesSection from "../components/Bundle";
import HeroSection from "../components/Hero";
import IngredientsSection from "../components/IngredientSection";
import NewsletterSection from "../components/NewsletterSection";
import RealResultsSection from "../components/RealResults";

const Index = () => {
  return (
      <>
        <HeroSection />
        <BundlesSection />
        <RealResultsSection />
        <BestSellersSection />
        <IngredientsSection />
        <NewsletterSection />
      </>
  );
};

export default Index;
