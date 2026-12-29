"use client";
import { CheckCircle } from "lucide-react";
import { reviewStatus } from "../utils/recommendationSession";
import DismissibleAlert from "@/components/ui/DismissibleAlert";

import { useEffect, useState } from "react";
import {
  parsePricePaise,
  formatPricePaise,
} from "../../blog-editor/utils/price";
import { allowedRect } from "../geometry/rectangles";

export default function AIRecommendationsPanel({
  available,
  canAnalyze,
  loading,
  analysis,
  reviewSession,
  stale,
  selected,
  onSelect,
  onAnalyze,
  onCancel,
  onCancelAdjust,
  onDismiss,
  onAdjust,
  onAccept,
  regions,
  dimensions,
  error,
  onManual,
}) {
  const sessionStatus = reviewStatus(reviewSession, stale);
  const [consent, setConsent] = useState(false);
  const [editing, setEditing] = useState(null);
  const [names, setNames] = useState({});
  const [inputError, setInputError] = useState("");
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setEditing((current) => {
        if (!current) return current;
        const candidate = analysis?.recommendations.find(
          (item) => item.id === current.id,
        );
        if (!candidate) return null;
        return {
          ...current,
          ...Object.fromEntries(
            Object.entries(candidate.selection.rect).map(([key, value]) => [
              key,
              String(value),
            ]),
          ),
        };
      });
    });
    return () => {
      active = false;
    };
  }, [analysis]);
  function adjust(item) {
    setEditing({
      id: item.id,
      ...Object.fromEntries(
        Object.entries(item.selection.rect).map(([key, value]) => [
          key,
          String(value),
        ]),
      ),
      price: `${Math.floor(item.suggested_price_minor / 100)}.${String(item.suggested_price_minor % 100).padStart(2, "0")}`,
    });
    setInputError("");
    onSelect(item.id, true);
  }
  function apply(item) {
    try {
      if (
        ["x", "y", "width", "height"].some((key) => !/^\d+$/.test(editing[key]))
      )
        throw new Error("Coordinates must be whole numbers.");
      const rect = Object.fromEntries(
        ["x", "y", "width", "height"].map((key) => [key, Number(editing[key])]),
      );
      if (!allowedRect(rect, regions, dimensions))
        throw new Error(
          "The region must fit inside the image without overlapping another region.",
        );
      const price = parsePricePaise(editing.price);
      onAdjust(item.id, rect, price);
      setEditing(null);
      setInputError("");
    } catch (problem) {
      setInputError(problem.message);
    }
  }
  return (
    <div className="image-ai-panel">
      <p>
        Discover which parts of your image could be worth monetizing. AI
        suggests regions and prices; you decide what to lock.
      </p>
      {!available ? (
        <div className="image-empty image-empty-ai">
          <p>AI recommendations are currently unavailable.</p>
          <p>Manual Blur is temporarily unavailable.</p>
          <button type="button" className="image-action" disabled onClick={onManual}>
            Use Manual Blur
          </button>
        </div>
      ) : (
        <>
          <p>
            The saved image will be analyzed by the configured AI provider
            through the backend. Recommendations are advisory, you decide
            whether to accept them, and suggested prices do not guarantee
            revenue.
          </p>
          <label>
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
            />{" "}
            I understand and agree to analyze this saved image.
          </label>
          {loading ? (
            <div role="status">
              <p>
                Analyzing your image. Finding visually valuable regions and
                suggesting individual prices.
              </p>
              <button type="button" onClick={onCancel}>
                Cancel analysis
              </button>
              <p>
                Cancellation stops waiting in the editor; provider processing
                may continue.
              </p>
            </div>
          ) : (
            <button
              type="button"
              className="image-action"
              disabled={!consent || !canAnalyze}
              onClick={onAnalyze}
            >
              Analyze image
            </button>
          )}
          {error && (
            <DismissibleAlert key={error}>
              {error}
            </DismissibleAlert>
          )}
          {reviewSession && <p role="status">{reviewSession.pendingIds.length} pending ? {reviewSession.acceptedIds.length} accepted ? {reviewSession.dismissedIds.length} dismissed ? {reviewSession.invalidatedIds.length} invalidated</p>}
          {sessionStatus === "empty" && <div className="image-empty"><p>No regions suggested</p><p>AI couldn?t identify suitable regions. Manual Blur is temporarily unavailable.</p><button type="button" disabled onClick={onManual}>Use Manual Blur</button></div>}
          {sessionStatus === "insufficient_source" && <div className="image-empty"><p>Not enough source material</p><p>Manual Blur is temporarily unavailable.</p></div>}
          {["all-accepted", "all-dismissed", "mixed-review"].includes(sessionStatus) && <div className="image-ai-complete" role="status"><CheckCircle size={20} aria-hidden="true" /><div><strong>{sessionStatus === "all-accepted" ? "All recommendations accepted" : sessionStatus === "all-dismissed" ? "All recommendations dismissed" : "Recommendations reviewed"}</strong><p>{reviewSession.acceptedIds.length} accepted ? {reviewSession.pendingIds.length} remaining</p>{reviewSession.invalidatedIds.length > 0 && <p>{reviewSession.invalidatedIds.length} no longer compatible</p>}</div></div>}
          {sessionStatus === "stale" && <p role="status">Suggestions are out of date because the saved image changed.</p>}
          {sessionStatus === "failed" && <p role="status">The recommendation could not be confirmed. Review the saved image before continuing.</p>}
          {analysis?.recommendations.map((item) => (
            <article
              className={`image-ai-card ${selected === item.id ? "active" : ""}`}
              key={item.id}
            >
              <button
                type="button"
                className="image-ai-card-select"
                onClick={() => onSelect(item.id)}
              >
                <strong>{item.description || "Suggested region"}</strong>
                <span>Recommendation score: {item.score}/100</span>
              </button>
              <p>Advisory assessment, not a conversion prediction.</p>
              <strong>Why monetize this region?</strong>
              <p>{item.reason}</p>
              <strong>
                Suggested price: {formatPricePaise(item.suggested_price_minor)}
              </strong>
              <p>{item.price_reason}</p>
              {editing?.id === item.id && (
                <div className="image-ai-adjust">
                  <div className="image-fields">
                    {["x", "y", "width", "height"].map((key) => (
                      <label key={key}>
                        {key}
                        <input
                          inputMode="numeric"
                          value={editing[key]}
                          onChange={(event) =>
                            setEditing({
                              ...editing,
                              [key]: event.target.value,
                            })
                          }
                        />
                      </label>
                    ))}
                  </div>
                  <label>
                    Price (INR)
                    <input
                      inputMode="decimal"
                      value={editing.price}
                      onChange={(event) =>
                        setEditing({ ...editing, price: event.target.value })
                      }
                    />
                  </label>
                  {inputError && <DismissibleAlert key={inputError}>{inputError}</DismissibleAlert>}
                  <button type="button" onClick={() => apply(item)}>
                    Apply adjustment
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCancelAdjust();
                      setEditing(null);
                      setInputError("");
                    }}
                  >
                    Cancel
                  </button>
                </div>
              )}
              <label>Section name
                <input maxLength={100} value={names[item.id] ?? item.description.slice(0, 100)} onChange={(event) => setNames((current) => ({ ...current, [item.id]: event.target.value }))} />
              </label>
              <div className="image-ai-actions">
                <button
                  type="button"
                  disabled={!canAnalyze || loading || editing?.id === item.id || !(names[item.id] ?? item.description.slice(0, 100)).trim()}
                  onClick={() => onAccept(item, (names[item.id] ?? item.description.slice(0, 100)).trim())}
                >
                  Accept
                </button>
                <button type="button" disabled={!canAnalyze || loading} onClick={() => adjust(item)}>
                  Adjust
                </button>
                <button type="button" disabled={!canAnalyze || loading} onClick={() => onDismiss(item.id)}>
                  Dismiss
                </button>
              </div>
            </article>
          ))}
        </>
      )}
    </div>
  );
}
