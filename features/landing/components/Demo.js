"use client";
import { useState } from "react";
import ArticleDemo from "./ArticleDemo";
import ImageDemo from "./ImageDemo";
import { BRAND } from "@/config/brand.config";
import Arrow from "@/components/ui/Arrow";
import { Check, RotateCcw, X } from "lucide-react";
export function Demo() {
  const [tab, setTab] = useState("Articles");
  const [unlocked, setUnlocked] = useState(false);
  function change(next) {
    setTab(next);
    setUnlocked(false);
  }
  return (
    <div className="demo-grid">
      <div className="demo-window">
        <div className="demo-top">
          <div className="tabs" role="tablist" aria-label="Content type">
            {["Articles", "Images"].map((t) => (
              <button
                key={t}
                role="tab"
                aria-selected={tab === t}
                onClick={() => change(t)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                    e.preventDefault();
                    change(tab === "Articles" ? "Images" : "Articles");
                  }
                }}
                className={tab === t ? "active" : ""}
              >
                {t}
              </button>
            ))}
          </div>
          <span className="demo-label">
            <span /> INTERACTIVE DEMO
          </span>
        </div>
        <div role="tabpanel" className="demo-body">
          {tab === "Articles" ? (
            <ArticleDemo unlocked={unlocked} setUnlocked={setUnlocked} />
          ) : (
            <ImageDemo unlocked={unlocked} setUnlocked={setUnlocked} />
          )}
        </div>
        <div className="demo-bottom">
          <span>Sample content · No payment required</span>
          <button onClick={() => setUnlocked(false)} disabled={!unlocked}>
            <RotateCcw className="ui-icon" size={13} aria-hidden="true" /> Reset
            demo
          </button>
        </div>
      </div>
      <div className="demo-explainer">
        <span className="eyebrow">A MORE THOUGHTFUL EXCHANGE</span>
        <h3>
          Let curiosity lead
          <br />
          <em>the way.</em>
        </h3>
        <p>
          Your work isn’t all or nothing. Give your audience something to
          connect with first, then let them choose what they want to unlock.
        </p>
        <div className="comparison">
          <div>
            <span className="comparison-icon muted">
              <X className="ui-icon" size={16} aria-hidden="true" />
            </span>
            <p>
              <strong>The old way</strong>
              <br />
              One paywall for the whole story.
            </p>
          </div>
          <div>
            <span className="comparison-icon purple">
              <Check className="ui-icon" size={16} aria-hidden="true" />
            </span>
            <p>
              <strong>The {BRAND.name} way</strong>
              <br />
              Small unlocks, meaningful choices.
            </p>
          </div>
        </div>
        <p className="small-note">
          <Arrow className="arrow-left" />{" "}
          <span>Select a tab and try it for yourself</span>
        </p>
      </div>
    </div>
  );
}
