"use client";
import { Children, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FileText, Image as ImageIcon, LockKeyhole } from "lucide-react";
import {
  getPublicPreview,
  safePublicPreviewPath,
} from "../services/explore.service";

function SafePreview({ post }) {
  const anchor = useRef(null);
  const [visible, setVisible] = useState(false);
  const [asset, setAsset] = useState(null);
  const [failed, setFailed] = useState(false);
  const path = safePublicPreviewPath(post);
  useEffect(() => {
    const node = anchor.current;
    if (!node || !path) return;
    if (typeof IntersectionObserver === "undefined") {
      const timer = setTimeout(() => setVisible(true), 0);
      return () => clearTimeout(timer);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          setVisible(true);
        }
      },
      { rootMargin: "300px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [path]);
  useEffect(() => {
    if (!visible || !path) return;
    const controller = new AbortController();
    let url;
    getPublicPreview(post, { signal: controller.signal })
      .then((blob) => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setAsset({ path, url });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [visible, path, post]);
  const url = asset?.path === path && !failed ? asset.url : null;
  return (
    <div
      className={`explore-card-media${url ? " has-preview" : ""}`}
      ref={anchor}
    >
      {url ? (
        // Public PNG is server-masked and checked by the API client; never the original.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={post.title}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <div
          className="explore-media-placeholder"
          aria-label="Image preview unavailable"
        >
          <ImageIcon size={28} aria-hidden="true" />
        </div>
      )}
    </div>
  );
}

export function PostCard({ post }) {
  const isBlog = post.type === "blog";
  const initials = post.creator.display_name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("");
  return (
    <article className={`explore-card ${isBlog ? "blog-card" : "image-card"}`}>
      <Link
        href={`/content/${post.id}`}
        prefetch={false}
        className="explore-card-link"
        aria-label={`${isBlog ? "Read" : "View"} ${post.title}`}
      >
        {isBlog ? (
          <div
            className="explore-card-media explore-media-placeholder"
            aria-hidden="true"
          >
            <FileText size={28} />
          </div>
        ) : (
          <SafePreview post={post} />
        )}
        <div className="explore-card-body">
          <div className="explore-card-type">
            {isBlog ? (
              <FileText size={13} aria-hidden="true" />
            ) : (
              <ImageIcon size={13} aria-hidden="true" />
            )}{" "}
            {isBlog ? "BLOG" : "IMAGE"}
            {post.category && (
              <>
                <span> / </span>
                {post.category.toUpperCase()}
              </>
            )}
          </div>
          <h3>{post.title}</h3>
          {post.description && (
            <p className="explore-card-excerpt">{post.description}</p>
          )}
          <div className="explore-creator">
            <span className="explore-avatar" aria-hidden="true">
              {initials}
            </span>
            <span>{post.creator.display_name}</span>
          </div>
          <div className="explore-card-footer">
            <span>
              <LockKeyhole size={13} aria-hidden="true" />{" "}
              {post.premium_section_count} premium{" "}
              {isBlog ? "sections" : "regions"}
            </span>
            <time dateTime={post.published_at}>
              {new Intl.DateTimeFormat("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
                timeZone: "UTC",
              }).format(new Date(post.published_at))}
            </time>
          </div>
        </div>
      </Link>
    </article>
  );
}

export function MasonryGrid({ children, imageOnly = false }) {
  return (
    <div className={`explore-masonry ${imageOnly ? "images-only" : ""}`}>
      {Children.map(children, (child) => (
        <MasonryItem>{child}</MasonryItem>
      ))}
    </div>
  );
}

function MasonryItem({ children }) {
  const ref = useRef(null);
  const [rows, setRows] = useState(24);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () =>
      setRows(Math.ceil((element.getBoundingClientRect().height + 20) / 28));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="masonry-item" style={{ gridRowEnd: `span ${rows}` }}>
      <div ref={ref}>{children}</div>
    </div>
  );
}

export function EditorialGrid({ children }) {
  return <div className="explore-editorial">{children}</div>;
}
