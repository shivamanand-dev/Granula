"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FileText, Image as ImageIcon, LockKeyholeOpen } from "lucide-react";
import {
  getSafePreviewImage,
  studioPreviewRevision,
} from "../../image/services/image.service";

function SafeThumbnail({ item, context }) {
  const anchor = useRef(null);
  const [visible, setVisible] = useState(false);
  const [asset, setAsset] = useState(null);
  const revision = studioPreviewRevision(item);
  useEffect(() => {
    if (!anchor.current) return;
    if (typeof IntersectionObserver === "undefined") {
      queueMicrotask(() => setVisible(true));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(anchor.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!visible || revision === null || !context) return;
    const controller = new AbortController();
    let url;
    getSafePreviewImage(item.id, revision, {
      context,
      signal: controller.signal,
    })
      .then((blob) => {
        if (!controller.signal.aborted) {
          url = URL.createObjectURL(blob);
          setAsset({ url, id: item.id, revision, context });
        }
      })
      .catch(() => {});
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [visible, revision, context, item.id]);
  const url =
    asset?.id === item.id &&
    asset.revision === revision &&
    asset.context === context
      ? asset.url
      : null;
  const Icon = item.type === "image" ? ImageIcon : FileText;
  return (
    <div className="library-card-media" ref={anchor}>
      {url /* Authenticated, revision-pinned safe image; never the original. */ ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={item.title} />
      ) : (
        <div className="library-card-placeholder">
          <Icon size={28} aria-hidden="true" />
        </div>
      )}
    </div>
  );
}

export default function LibraryContentCard({ post, view, context }) {
  const isBlog = post.type === "blog";
  const date =
    view === "publications" ? post.published_at : post.lastPurchasedAt;
  const validDate = Number.isFinite(Date.parse(date));
  return (
    <article className="library-card">
      <SafeThumbnail
        item={post}
        context={view === "publications" ? context : null}
      />
      <div className="library-card-body">
        <p className="library-card-type">
          {isBlog ? "BLOG" : "IMAGE"}
          {post.category && (
            <>
              {" "}
              <span> / </span> {post.category.toUpperCase()}
            </>
          )}
        </p>
        <h3>{post.title}</h3>
        {post.description && (
          <p className="library-card-creator">{post.description}</p>
        )}
        {view === "purchases" && post.creator?.display_name && (
          <p className="library-card-creator">By {post.creator.display_name}</p>
        )}
        {view === "purchases" ? (
          <div className="library-card-ownership">
            <LockKeyholeOpen size={15} aria-hidden="true" />
            {post.purchasedUnitIds.length} {isBlog ? "sections" : "regions"}{" "}
            unlocked
          </div>
        ) : (
          Number.isSafeInteger(post.section_count) && (
            <div className="library-card-ownership">
              {post.section_count} premium {isBlog ? "sections" : "regions"}
            </div>
          )
        )}
        {validDate && (
          <p className="library-card-date">
            {view === "publications" ? "Published" : "Unlocked"} on{" "}
            {new Intl.DateTimeFormat("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
              timeZone: "UTC",
            }).format(new Date(date))}
          </p>
        )}
        {view === "purchases" ? (
          <div className="reader-purchase-links">
            {post.status === "published" && (
              <Link
                className="library-card-action library-card-link"
                href={`/content/${post.id}`}
                prefetch={false}
              >
                Open publication
              </Link>
            )}
            {post.purchasedUnitIds.map((id, index) => (
              <Link
                key={id}
                className="library-card-action library-card-link"
                prefetch={false}
                href={`/library/section/${id}?content=${encodeURIComponent(post.id)}&kind=${isBlog ? "text" : "image_region"}`}
              >
                Open purchased {isBlog ? "section" : "region"} {index + 1}
              </Link>
            ))}
          </div>
        ) : view === "publications" && !isBlog ? (
          <div className="reader-purchase-links">
            <Link
              href={`/studio/image/${post.id}`}
              prefetch={false}
              className="library-card-action library-card-link"
            >
              Manage image
            </Link>
            <Link
              href={`/content/${post.id}`}
              prefetch={false}
              className="library-card-action library-card-link"
            >
              View publication
            </Link>
          </div>
        ) : (
          <Link
            className="library-card-action library-card-link"
            href={`/content/${post.id}`}
            prefetch={false}
          >
            View publication
          </Link>
        )}
      </div>
    </article>
  );
}
