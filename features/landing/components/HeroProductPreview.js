import Arrow from "@/components/ui/Arrow";

export default function HeroProductPreview() {
  return (
    <div className="hero-art">
      <div className="art-glow" />
      <div className="hero-paper">
        <div className="paper-top">
          <span>THE SUNDAY EDIT</span>
          <span>?</span>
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
          <span>?</span>
          <div>
            <b>A little more to the story</b>
            <small>Unlock this section</small>
          </div>
          <strong>?19</strong>
        </div>
        <div className="paper-lines short">
          <i />
          <i />
        </div>
      </div>
      <div className="hero-photo">
        <div className="photo-lock">
          ? <span>?29</span>
        </div>
        <span className="photo-caption">
          A DIFFERENT PERSPECTIVE &nbsp; <Arrow />
        </span>
      </div>
      <div className="insight">
        <span className="spark">?</span>
        <div>
          <b>AI Insight</b>
          <strong>High-value section detected</strong>
          <small>Suggested price: ?19</small>
        </div>
      </div>
      <span className="art-index">01 / MADE FOR THE DETAILS</span>
    </div>
  );
}
