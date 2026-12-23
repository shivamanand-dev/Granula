import PlatformNavbar from "@/components/layout/PlatformNavbar";
import Footer from "@/components/layout/Footer";
import Hero from "@/features/landing/components/Hero";
import ValueStrip from "@/features/landing/components/ValueStrip";
import MonetizationDemo from "@/features/landing/components/MonetizationDemo";
import HowItWorks from "@/features/landing/components/HowItWorks";
import AIShowcase from "@/features/landing/components/AIShowcase";
import AudienceBenefits from "@/features/landing/components/AudienceBenefits";
import ContentDiscovery from "@/features/landing/components/ContentDiscovery";
import FinalCTA from "@/features/landing/components/FinalCTA";
export default function HomePage() {
  return (
    <>
      <PlatformNavbar />
      <main id="top">
        <Hero />
        <ValueStrip />
        <MonetizationDemo />
        <HowItWorks />
        <AIShowcase />
        <AudienceBenefits />
        <ContentDiscovery />
        <FinalCTA />
      </main>
      <Footer />
    </>
  );
}
