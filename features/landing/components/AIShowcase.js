import Heading from "@/components/ui/Heading";
import AIRecommendation from "./AIRecommendation";
import { CircleDot, Sparkles } from "lucide-react";
export default function AIShowcase() {
  return (
    <section className="ai-section">
      <div className="wrap ai-grid">
        <div>
          <span className="eyebrow icon-label">
            <Sparkles className="ui-icon" size={14} aria-hidden="true" />{" "}
            INTELLIGENCE FOR CREATORS
          </span>
          <h2>
            Know what your
            <br />
            <em>content is worth.</em>
          </h2>
          <p>
            AI helps identify valuable portions of your content, so you can make
            more informed monetization decisions without compromising your
            creative freedom.
          </p>
          <ul className="ai-list">
            <li>
              <Sparkles className="ui-icon" size={16} aria-hidden="true" />{" "}
              <span>Identify potentially high-value content sections.</span>
            </li>
            <li>
              <Sparkles className="ui-icon" size={16} aria-hidden="true" />{" "}
              <span>Receive suggested monetization opportunities.</span>
            </li>
            <li>
              <Sparkles className="ui-icon" size={16} aria-hidden="true" />{" "}
              <span>Maintain complete control over selection and pricing.</span>
            </li>
          </ul>
        </div>
        <div className="analysis-ui">
          <div className="analysis-bar">
            <span className="icon-label">
              <CircleDot className="ui-icon" size={12} aria-hidden="true" />{" "}
              CONTENT ANALYSIS
            </span>
            <span>ILLUSTRATIVE EXAMPLE</span>
          </div>
          <div className="analysis-content">
            <div className="analysis-article">
              <span>YOUR ARTICLE</span>
              <h3>
                The beauty of
                <br />
                <em>paying attention.</em>
              </h3>
              <i />
              <i />
              <i />
              <div className="highlight-lines">
                <i />
                <i />
                <i />
              </div>
              <i />
              <i />
            </div>
            <AIRecommendation />
          </div>
        </div>
      </div>
    </section>
  );
}
