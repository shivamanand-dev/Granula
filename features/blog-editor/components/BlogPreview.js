"use client";
import { useEffect, useRef } from "react";
import { LockKeyhole } from "lucide-react";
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
      <header>
        <div>
          <span>CONSUMER PREVIEW</span>
          <h2 id="blog-preview-title">{preview.title}</h2>
        </div>
        <button type="button" onClick={onClose}>
          Back to editor
        </button>
      </header>
      {preview.description && <p>{preview.description}</p>}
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
                    <LockKeyhole size={13} /> Locked section
                  </span>
                ) : (
                  fragment.runs.map((run, runIndex) => {
                    let value = run.text;
                    if (run.marks.includes("bold"))
                      value = <strong>{value}</strong>;
                    if (run.marks.includes("italic")) value = <em>{value}</em>;
                    if (run.marks.includes("underline")) value = <u>{value}</u>;
                    if (run.marks.includes("code"))
                      value = <code>{value}</code>;
                    return <span key={`${index}-${runIndex}`}>{value}</span>;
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
    </dialog>
  );
}
