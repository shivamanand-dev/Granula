import Arrow from "@/components/ui/Arrow";
import Heading from "@/components/ui/Heading";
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
          <a className="button dark" href="#demo">
            Start creating <Arrow />
          </a>
          <a className="button white" href="#discover">
            Explore content <Arrow />
          </a>
        </div>
        <span className="cta-star">?</span>
      </div>
    </section>
  );
}
