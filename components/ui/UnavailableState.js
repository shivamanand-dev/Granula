import Link from "next/link";
import { ArrowRight, Compass } from "lucide-react";
import "./unavailable-state.css";

export default function UnavailableState({ missing = true, onRetry }) {
  return (
    <section className="unavailable-state" aria-labelledby="unavailable-title">
      <div className="unavailable-card">
        <span className="unavailable-icon" aria-hidden="true">
          <Compass size={24} />
        </span>
        <span className="eyebrow">
          {missing ? "A LITTLE DETOUR" : "SOMETHING INTERRUPTED"}
        </span>
        <h1 id="unavailable-title">
          {missing ? "This page wandered off." : "We couldn’t load this page."}
        </h1>
        <p>
          {missing
            ? "The page may have moved, or this content may no longer be available. There’s still plenty to discover."
            : "There may be a temporary connection issue. Please try again in a moment."}
        </p>
        <div className="unavailable-actions">
          <Link href="/explore" className="button dark">
            Explore Granula <ArrowRight size={16} aria-hidden="true" />
          </Link>
          {onRetry ? (
            <button type="button" className="button outline" onClick={onRetry}>
              Try again
            </button>
          ) : (
            <Link href="/" className="button outline">
              Back to home
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
