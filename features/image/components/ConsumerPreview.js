"use client";
import { LockKeyhole } from "lucide-react";
import { formatPricePaise } from "../../blog-editor/utils/price";

/** Receives only the server-generated safe image, never the owner original. */
export default function ConsumerPreview({ preview, url, onClose }) {
  return (
    <section className="image-consumer-preview" aria-label="Consumer preview">
      <header>
        <div>
          <h1>Consumer preview</h1>
          <p>
            This is how your image will appear to viewers before they unlock
            premium regions.
          </p>
        </div>
        <button type="button" className="image-action" onClick={onClose}>
          Back to editor
        </button>
      </header>
      <article>
        <h2>{preview.title}</h2>
        {preview.description && <p>{preview.description}</p>}
        <div className="image-safe-frame">
          {/* The URL contains only the validated server-generated safe PNG. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={preview.title} />
          {preview.sections.map((section) => (
            <div
              aria-hidden="true"
              key={section.id}
              className="image-safe-mask"
              style={{
                left: `${(section.rect.x / preview.image.width) * 100}%`,
                top: `${(section.rect.y / preview.image.height) * 100}%`,
                width: `${(section.rect.width / preview.image.width) * 100}%`,
                height: `${(section.rect.height / preview.image.height) * 100}%`,
              }}
            >
              <span>
                <LockKeyhole size={13} aria-hidden="true" />{" "}
                {section.price_minor === null
                  ? "Price not set"
                  : formatPricePaise(section.price_minor)}
              </span>
            </div>
          ))}
        </div>
        {preview.sections.length > 0 && (
          <ul aria-label="Locked regions">
            {preview.sections.map((section, index) => (
              <li key={section.id}>
                <LockKeyhole size={15} aria-hidden="true" /> Region {index + 1}{" "}
                <strong>
                  {section.price_minor === null
                    ? "Price not set"
                    : formatPricePaise(section.price_minor)}
                </strong>
              </li>
            ))}
          </ul>
        )}
      </article>
    </section>
  );
}
