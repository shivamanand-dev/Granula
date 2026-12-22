import Arrow from "@/components/ui/Arrow";
import Heading from "@/components/ui/Heading";
import Link from "next/link";
import { Sparkles } from "lucide-react";
export default function FinalCTA() {
  return (
    <section className="final-cta">
      <div className="wrap">
        <span className="eyebrow">A BETTER WAY TO SHARE YOUR WORK</span>
        <h2>
          Every piece <em>has value.</em>
        </h2>
        <p>
          Create freely. Monetize selectively. Give your audience the choice.
        </p>
        <div className="button-row">
          <Link className="button dark" href="/signup">
            Start creating <Arrow />
          </Link>
          <Link className="button white" href="/explore">
            Explore content <Arrow />
          </Link>
        </div>
        <Sparkles className="cta-star ui-icon" size={40} aria-hidden="true" />
      </div>
    </section>
  );
}
