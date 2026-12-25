"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ImageOff } from "lucide-react";
import {
  getSafePreviewImage,
  studioPreviewRevision,
} from "../services/image.service";

export default function StudioImageCard({ item, context }) {
  const anchor = useRef(null);
  const [visible, setVisible] = useState(false);
  const [asset, setAsset] = useState(null);
  const [failed, setFailed] = useState(false);
  const revision = studioPreviewRevision(item);

  useEffect(() => {
    const node = anchor.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      let active = true;
      queueMicrotask(() => {
        if (active) setVisible(true);
      });
      return () => {
        active = false;
      };
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || revision === null || !context) return;
    const controller = new AbortController();
    let url = null;
    getSafePreviewImage(item.id, revision, {
      context,
      signal: controller.signal,
    })
      .then((blob) => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setAsset({ url, id: item.id, revision, context });
        setFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
      setAsset(null);
    };
  }, [visible, revision, context, item.id]);

  const imageUrl =
    asset?.id === item.id &&
    asset.revision === revision &&
    asset.context === context
      ? asset.url
      : null;
  return (
    <article ref={anchor} className="image-studio-card">
      <Link
        href={`/studio/image/${item.id}`}
        prefetch={false}
        aria-label={`Manage ${item.title}`}
      >
        <div className="image-studio-card-media">
          {imageUrl && !failed ? (
            // The URL is an authenticated, revision-pinned safe preview, never the original.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl}
              alt={item.title}
              onError={() => setFailed(true)}
            />
          ) : (
            <div
              className="image-studio-card-placeholder"
              aria-label={
                failed || revision === null
                  ? "Preview unavailable"
                  : "Loading image preview"
              }
            >
              <ImageOff size={22} aria-hidden="true" />
              <span>
                {failed || revision === null
                  ? "Preview unavailable"
                  : "Loading preview..."}
              </span>
            </div>
          )}
          <span className="image-studio-card-status">{item.status}</span>
        </div>
        <div className="image-studio-card-body">
          <h2>{item.title}</h2>
          <p>
            {item.section_count} regions · Updated{" "}
            {new Date(item.updated_at).toLocaleDateString("en-IN", {
              timeZone: "UTC",
            })}
          </p>
          <span>
            {item.status === "draft"
              ? "Edit and publish"
              : item.status === "unpublished"
                ? "Manage and republish"
                : "Manage image"}
          </span>
        </div>
      </Link>
      {item.status === "published" && (
        <Link
          className="image-studio-public-link"
          href={`/content/${item.id}`}
          prefetch={false}
        >
          View publication
        </Link>
      )}
    </article>
  );
}
