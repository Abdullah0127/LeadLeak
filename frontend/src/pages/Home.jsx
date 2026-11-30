import AudienceSection from "../components/marketing/AudienceSection";
import FaqSection from "../components/marketing/FaqSection";
import FeaturesSection from "../components/marketing/FeaturesSection";
import FinalCtaSection from "../components/marketing/FinalCtaSection";
import HeroSection from "../components/marketing/HeroSection";
import HowItWorksSection from "../components/marketing/HowItWorksSection";
import PricingSection from "../components/marketing/PricingSection";
import TestimonialsSection from "../components/marketing/TestimonialsSection";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

// ==========================================
// PUBLIC HOMEPAGE
// ==========================================
// Section anchors used by the header/footer: #features, #how-it-works,
// #who-its-for, #testimonials, #pricing, #faq.

function Home() {
  useDocumentTitle(null);

  return (
    <>
      <HeroSection />
      <FeaturesSection />
      <HowItWorksSection />
      <AudienceSection />
      <TestimonialsSection />
      <PricingSection />
      <FaqSection />
      <FinalCtaSection />
    </>
  );
}

export default Home;
