import Arrow from "@/components/ui/Arrow";
import Heading from "@/components/ui/Heading";
import HeroContent from "./HeroContent";
import HeroProductPreview from "./HeroProductPreview";
export default function Hero() {
  return (
    <section className="hero wrap">
      <HeroContent />
      <HeroProductPreview />
    </section>
  );
}
