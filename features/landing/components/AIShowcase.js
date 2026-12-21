import Arrow from "@/components/ui/Arrow";
import Heading from "@/components/ui/Heading";
import AIRecommendation from "./AIRecommendation";
export default function AIShowcase() {
  return (
    <section className="ai-section">
      <div className="wrap ai-grid">
        <div>
          <span className="eyebrow">? &nbsp; INTELLIGENCE FOR CREATORS</span>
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
            <li>Identify potentially high-value content sections.</li>
            <li>Receive suggested monetization opportunities.</li>
            <li>Maintain complete control over selection and pricing.</li>
          </ul>
        </div>
        <div className="analysis-ui">
          <div className="analysis-bar">
            <span>? &nbsp; CONTENT ANALYSIS</span>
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
