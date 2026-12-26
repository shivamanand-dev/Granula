"use client";
import { useEffect, useRef } from "react";
import { ArrowLeft, LockKeyhole, X } from "lucide-react";
import { formatPricePaise } from "../utils/price";

export default function BlogPreview({ preview, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    node.showModal();
    return () => {
      if (node.open) node.close();
    };
  }, []);
  return (
    <dialog
      className="blog-dialog blog-safe-preview"
      ref={ref}
      aria-labelledby="blog-preview-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="blog-preview-header">
        <div>
          <span>READER VIEW</span>
          <h2 id="blog-preview-title">Consumer preview</h2>
        </div>
        <button
          className="blog-preview-close"
          type="button"
          onClick={onClose}
          aria-label="Close preview"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      <div className="blog-preview-scroll">
        <article className="blog-preview-article">
          <h3>{preview.title}</h3>
          <p>By {preview.creator.display_name}</p>
          {preview.description && (
            <p className="blog-preview-description">{preview.description}</p>
          )}
          <div className="blog-preview-body">
            {preview.blocks.map((block) => {
              const Tag = {
                paragraph: "p",
                heading_1: "h2",
                heading_2: "h3",
                quote: "blockquote",
                bullet_item: "p",
                ordered_item: "p",
              }[block.kind];
              return (
                <Tag key={block.id}>
                  {block.fragments.map((fragment, index) =>
                    fragment.kind === "locked" ? (
                      <span className="blog-preview-lock" key={index}>
                        <LockKeyhole size={13} /> Locked section ? {(() => { const section = preview.sections.find((item) => item.id === fragment.section_id); return section.price_minor === null ? "Price not set" : formatPricePaise(section.price_minor); })()}
                      </span>
                    ) : (
                      fragment.runs.map((run, runIndex) => {
                        let value = run.text;
                        if (run.marks.includes("bold"))
                          value = <strong>{value}</strong>;
                        if (run.marks.includes("italic"))
                          value = <em>{value}</em>;
                        if (run.marks.includes("underline"))
                          value = <u>{value}</u>;
                        if (run.marks.includes("code"))
                          value = <code>{value}</code>;
                        return (
                          <span key={`${index}-${runIndex}`}>{value}</span>
                        );
                      })
                    ),
                  )}
                </Tag>
              );
            })}
          </div>
          {preview.sections.length > 0 && (
            <ul>
              {preview.sections.map((section, index) => (
                <li key={section.id}>
                  Section {index + 1} ·{" "}
                  {section.price_minor === null
                    ? "Price not set"
                    : formatPricePaise(section.price_minor)}
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>
      <footer className="blog-preview-footer">
        <span>This preview shows what readers can see.</span>
        <button className="blog-preview-return" type="button" onClick={onClose}>
          <ArrowLeft size={16} aria-hidden="true" /> Back to editor
        </button>
      </footer>
    </dialog>
  );
}
