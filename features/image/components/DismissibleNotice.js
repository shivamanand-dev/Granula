"use client";
import { useLayoutEffect, useState } from "react";
import { Info, X } from "lucide-react";

export default function DismissibleNotice({
  children,
  onDismiss,
  hidden = false,
}) {
  const [dismissed, setDismissed] = useState(false);
  // Next.js may preserve page state while hidden; show persistent guidance on return.
  useLayoutEffect(() => () => setDismissed(false), []);
  if (dismissed || hidden) return null;
  return (
    <div
      className="image-preview-note image-upload-instruction image-dismissible-notice"
      role="status"
    >
      <Info size={17} aria-hidden="true" />
      <span>{children}</span>
      <button
        type="button"
        aria-label="Dismiss information"
        onClick={() => {
          setDismissed(true);
          onDismiss?.();
        }}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
