import Arrow from "@/components/ui/Arrow";
import Heading from "@/components/ui/Heading";
import Link from "next/link";
import { Check, Circle, Sparkles } from "lucide-react";
export default function AudienceBenefits() {
  return (
    <section className="section wrap" id="creators">
      <Heading
        eyebrow="A LITTLE MORE POSSIBILITY"
        title={
          <>
            Better for both sides
            <br />
            of <em>the story.</em>
          </>
        }
      />
      <div className="benefits">
        <div className="benefit creator">
          <span className="benefit-label">01 / FOR CREATORS</span>
          <div className="benefit-symbol">
            <Sparkles className="ui-icon" size={35} aria-hidden="true" />
          </div>
          <h3>
            Your creativity.
            <br />
            <em>Your terms.</em>
          </h3>
          <p>Make more room for your work to work for you.</p>
          <ul>
            <li>
              <Check className="ui-icon" size={16} aria-hidden="true" />
              <span>Monetize individual sections.</span>
            </li>
            <li>
              <Check className="ui-icon" size={16} aria-hidden="true" />
              <span>Set your own prices.</span>
            </li>
            <li>
              <Check className="ui-icon" size={16} aria-hidden="true" />
              <span>Keep introductory content accessible.</span>
            </li>
            <li>
              <Check className="ui-icon" size={16} aria-hidden="true" />
              <span>Use AI to discover monetization opportunities.</span>
            </li>
          </ul>
          <a href="#demo">
            See how it works <Arrow />
          </a>
        </div>
        <div className="benefit reader">
          <span className="benefit-label">02 / FOR READERS</span>
          <div className="benefit-symbol">
            <Circle className="ui-icon" size={35} aria-hidden="true" />
          </div>
          <h3>
            Pay for what
            <br />
            <em>matters.</em>
          </h3>
          <p>Find the ideas and perspectives worth a little more.</p>
          <ul>
            <li>
              <Check className="ui-icon" size={16} aria-hidden="true" />
              <span>Explore content before purchasing.</span>
            </li>
            <li>
              <Check className="ui-icon" size={16} aria-hidden="true" />
              <span>Unlock only the sections you want.</span>
            </li>
            <li>
              <Check className="ui-icon" size={16} aria-hidden="true" />
              <span>Avoid mandatory subscriptions.</span>
            </li>
            <li>
              <Check className="ui-icon" size={16} aria-hidden="true" />
              <span>Support creators through individual purchases.</span>
            </li>
          </ul>
          <Link href="/explore">
            Explore content <Arrow />
          </Link>
        </div>
      </div>
    </section>
  );
}
