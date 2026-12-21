import Arrow from "@/components/ui/Arrow";
import Heading from "@/components/ui/Heading";
import Link from "next/link";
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
          <a className="button white" href="#discover">
            Explore content <Arrow />
          </a>
        </div>
        <span className="cta-star">?</span>
      </div>
    </section>
  );
}
