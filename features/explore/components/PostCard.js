"use client";
import { Children, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { FileText, Image as ImageIcon, LockKeyhole } from "lucide-react";
import Arrow from "@/components/ui/Arrow";

export function PostCard({ post }) {
  const isBlog = post.type === "blog";
  const initials = post.creator.name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("");
  return (
    <article className={`explore-card ${isBlog ? "blog-card" : "image-card"}`}>
      <div
        className="explore-card-media"
        style={{ aspectRatio: `${post.media.width} / ${post.media.height}` }}
      >
        <Image
          src={post.media.src}
          alt={post.media.alt}
          fill
          sizes="(max-width: 420px) 100vw, (max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"
        />
      </div>
      <div className="explore-card-body">
        <div className="explore-card-type">
          {isBlog ? (
            <FileText size={13} aria-hidden="true" />
          ) : (
            <ImageIcon size={13} aria-hidden="true" />
          )}{" "}
          {isBlog ? "BLOG" : "IMAGE"}
          <span> / </span>
          {post.category.toUpperCase()}
        </div>
        <h3>{post.title}</h3>
        <p className="explore-card-excerpt">{post.excerpt}</p>
        <div className="explore-creator">
          <span className="explore-avatar" aria-hidden="true">
            {initials}
          </span>
          <span>
            {post.creator.name}
            {isBlog && (
              <>
                {" "}
                <span className="explore-separator">&middot;</span>{" "}
                {post.readingTime} min read
              </>
            )}
          </span>
        </div>
        <div className="explore-card-footer">
          <span>
            <LockKeyhole size={13} aria-hidden="true" /> {post.premiumPartCount}{" "}
            premium {isBlog ? "sections" : "regions"}
          </span>
          <strong>From &#8377;{post.startingPrice}</strong>
          <Arrow size={15} />
        </div>
      </div>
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
