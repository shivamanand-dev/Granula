"use client";
import { useEffect, useRef } from "react";
import { visiblePublicationIssues } from "../utils/publicationValidation";

export default function LifecycleDialog({
  action,
  content,
  issues,
  busy,
  onClose,
  onConfirm,
}) {
  const dialog = useRef(null);
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    node.showModal();
    return () => {
      if (node.open) node.close();
    };
  }, []);
  const unpublish = action === "unpublish";
  const visibleIssues = visiblePublicationIssues(issues, busy);
  return (
    <dialog
      ref={dialog}
      className="image-lifecycle-dialog"
      aria-labelledby="image-lifecycle-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <h2 id="image-lifecycle-title">
        {unpublish
          ? "Unpublish this image?"
          : content.status === "unpublished"
            ? "Republish your image?"
            : "Publish your image?"}
      </h2>
      <p>
        <strong>{content.title}</strong> · {content.sections.length} premium
        regions
      </p>
      {unpublish ? (
        <p>
          Your image will no longer be visible in Explore. Viewers who
          previously purchased premium regions will retain access to their
          purchases.
        </p>
      ) : (
        <>
          <p>
            Your image will become visible to viewers. After publishing, you can
            update region prices, but the image, its details and premium region
            selections cannot be changed.
          </p>
          {content.sections.length === 0 && (
            <p>This image will be published without paid regions.</p>
          )}
        </>
      )}
      {!unpublish && visibleIssues.length > 0 && (
        <div role="alert">
          <strong>Before publishing:</strong>
          <ul>
            {visibleIssues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="image-lifecycle-actions">
        <button type="button" disabled={busy} onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="image-action"
          disabled={busy || (!unpublish && issues.length > 0)}
          onClick={onConfirm}
        >
          {busy ? "Saving..." : unpublish ? "Unpublish" : "Publish image"}
        </button>
      </div>
    </dialog>
  );
}
