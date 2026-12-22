import Arrow from "@/components/ui/Arrow";
import { LockKeyhole, Sparkles } from "lucide-react";

export default function HeroProductPreview() {
  return (
    <div className="hero-art">
      <div className="art-glow" />
      <div className="hero-paper">
        <div className="paper-top">
          <span>THE SUNDAY EDIT</span>
          <Sparkles
            className="ui-icon paper-icon"
            size={18}
            aria-hidden="true"
          />
        </div>
        <div className="paper-category">CULTURE &nbsp; / &nbsp; 5 MIN READ</div>
        <h2>
          Finding space
          <br />
          <em>to simply be.</em>
        </h2>
        <p className="paper-by">
          Words by Anika Rao &nbsp; · &nbsp; 8 min read
        </p>
        <div className="paper-lines">
          <i />
          <i />
          <i />
          <i />
        </div>
        <div className="paper-lock">
          <LockKeyhole
            className="ui-icon paper-lock-icon"
            size={18}
            aria-hidden="true"
          />
          <div>
            <b>A little more to the story</b>
            <small>Unlock this section</small>
          </div>
          <strong>&#8377;19</strong>
        </div>
        <div className="paper-lines short">
          <i />
          <i />
        </div>
      </div>
      <div className="hero-photo">
        <div className="photo-lock">
          <LockKeyhole className="ui-icon" size={16} aria-hidden="true" />{" "}
          <span>&#8377;29</span>
        </div>
        <span className="photo-caption">
          A DIFFERENT PERSPECTIVE <Arrow size={12} />
        </span>
      </div>
      <div className="insight">
        <span className="spark">
          <Sparkles className="ui-icon" size={16} aria-hidden="true" />
        </span>
        <div>
          <b>AI Insight</b>
          <strong>High-value section detected</strong>
          <small>Suggested price: &#8377;19</small>
        </div>
      </div>
      <span className="art-index">01 / MADE FOR THE DETAILS</span>
    </div>
  );
}
