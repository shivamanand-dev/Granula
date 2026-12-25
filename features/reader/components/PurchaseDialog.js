"use client";
import { useEffect, useRef } from "react";
import { formatPricePaise } from "@/features/blog-editor/utils/price";

export default function PurchaseDialog({ title, section, label, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => {
      if (node.open) node.close();
    };
  }, []);
  return (
    <dialog
      className="reader-dialog"
      ref={dialog}
      aria-labelledby="reader-purchase-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id="reader-purchase-title">Unlock this section</h2>
      <p>
        <strong>{title}</strong>
      </p>
      <p>
        {label} · {formatPricePaise(section.price_minor)}
      </p>
      <p>Access applies only to this selected section.</p>
      <p role="status">Purchasing is currently unavailable.</p>
      <div className="reader-filters">
        <button type="button" className="button outline" onClick={onClose}>
          Close
        </button>
        <button type="button" className="button dark" disabled>
          Purchase unavailable
        </button>
      </div>
    </dialog>
  );
}
