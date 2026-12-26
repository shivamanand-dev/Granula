"use client";
import { useEffect, useRef } from "react";
import { Check, AlertCircle } from "lucide-react";

export default function BlogLifecycleDialog({ unpublish, checklist, busy, canConfirm, onClose, onConfirm }) {
  const ref = useRef(null);
  useEffect(() => { const node = ref.current; node.showModal(); return () => { if (node.open) node.close(); }; }, []);
  return <dialog ref={ref} className="blog-dialog" aria-labelledby="blog-lifecycle-title" onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <h2 id="blog-lifecycle-title">{unpublish ? "Unpublish this blog?" : "Publish this blog?"}</h2>
    {unpublish ? <p>The blog will be hidden from public view. Existing purchases remain accessible.</p> : <>
      <p>First publication permanently freezes the article body, metadata and premium section membership. Valid prices can still be updated.</p>
      <ul>{checklist.map((item) => <li key={item.label}>{item.ok ? "✓" : "Needs attention:"} {item.label}</li>)}</ul>
      <p>Save changes, resolve conflicts and open the current secure preview before publishing.</p>
    </>}
    <div className="blog-dialog-actions"><button type="button" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="blog-dialog-primary" disabled={busy || !canConfirm || (!unpublish && checklist.some((item) => !item.ok))} onClick={onConfirm}>{busy ? "Saving…" : unpublish ? "Unpublish" : "Confirm publication"}</button></div>
  </dialog>;
}
