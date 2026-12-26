"use client";

import { X } from "lucide-react";

export default function FloatingNotice({
  children,
  onDismiss,
  tone = "error",
  actions,
}) {
  return (
    <div
      className={`floating-notice floating-notice--${tone}`}
      role={tone === "error" ? "alert" : "status"}
    >
      <div className="floating-notice-content">
        {children}
        {actions}
      </div>
      <button
        type="button"
        className="floating-notice-close"
        aria-label="Dismiss notification"
        onClick={onDismiss}
      >
        <X size={17} aria-hidden="true" />
      </button>
    </div>
  );
}
