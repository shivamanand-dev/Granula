import { LockKeyhole, Sparkles } from "lucide-react";

export default function AuthVisualPanel({ mode }) {
  const isSignup = mode === "signup";
  return (
    <aside className="auth-visual" aria-hidden="true">
      <div className="auth-visual-inner">
        <span className="eyebrow">
          {isSignup ? "CREATE WITHOUT LIMITS" : "EVERY PIECE HAS VALUE"}
        </span>
        <h2>
          {isSignup ? (
            <>
              Your creativity.
              <br />
              <em>Your terms.</em>
            </>
          ) : (
            <>
              Great content.
              <br />
              <em>Worth every piece.</em>
            </>
          )}
        </h2>
        <p>
          {isSignup
            ? "Monetize the parts that matter, while keeping the rest accessible."
            : "A better way to create, discover, and value digital content."}
        </p>
        {isSignup ? <ImagePreview /> : <ArticlePreview />}
        <span className="auth-visual-caption">
          ILLUSTRATIVE PREVIEW &nbsp; / &nbsp; MADE FOR THE DETAILS
        </span>
      </div>
    </aside>
  );
}

function Insight() {
  return (
    <div className="auth-insight">
      <span className="auth-insight-icon">
        <Sparkles className="ui-icon" size={17} aria-hidden="true" />
      </span>
      <div>
        <b>AI Insight</b>
        <strong>Potential value detected</strong>
        <small>Illustrative suggestion</small>
      </div>
    </div>
  );
}

function ArticlePreview() {
  return (
    <div className="auth-product auth-article-product">
      <div className="auth-preview-paper">
        <div className="auth-preview-top">
          <b>THE SUNDAY EDIT</b>
          <Sparkles className="ui-icon" size={16} aria-hidden="true" />
        </div>
        <span className="auth-preview-category">
          CULTURE &nbsp; / &nbsp; 5 MIN READ
        </span>
        <h3>
          Finding space
          <br />
          <em>to simply be.</em>
        </h3>
        <p>Words by Anika Rao</p>
        <div className="auth-lines">
          <i />
          <i />
          <i />
        </div>
        <div className="auth-preview-lock">
          <LockKeyhole className="ui-icon" size={17} aria-hidden="true" />
          <div>
            <b>A little more to the story</b>
            <small>Unlock this section</small>
          </div>
          <strong>{"\u20b9"}19</strong>
        </div>
        <div className="auth-lines short">
          <i />
          <i />
        </div>
      </div>
      <Insight />
    </div>
  );
}

function ImagePreview() {
  return (
    <div className="auth-product auth-image-product">
      <div className="auth-preview-image">
        <div className="auth-image-lock">
          <LockKeyhole className="ui-icon" size={22} aria-hidden="true" />
          <span>Unlock this detail</span>
          <b>{"\u20b9"}29</b>
        </div>
        <span className="auth-image-label">A DIFFERENT PERSPECTIVE</span>
      </div>
      <Insight />
    </div>
  );
}
