import Arrow from "@/components/ui/Arrow";
import Link from "next/link";
export default function HeroContent() {
  return (
    <div className="hero-copy">
      <div className="eyebrow">
        <span className="eyebrow-dot" /> THE FUTURE OF CREATOR MONETIZATION
      </div>
      <h1>
        Great content.
        <br />
        <em>Worth every piece.</em>
      </h1>
      <p>
        Turn the most valuable parts of your articles and images into
        individually purchasable content. Powered by AI. Priced by you.
      </p>
      <div className="button-row">
        <Link className="button dark" href="/signup">
          Start creating <Arrow />
        </Link>
        <a className="button outline" href="#discover">
          Explore content <Arrow />
        </a>
      </div>
      <div className="hero-note">
        <span>?</span> No subscriptions. No full-content paywalls.
      </div>
    </div>
  );
}
