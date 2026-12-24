import Image from "next/image";
import { LockKeyholeOpen } from "lucide-react";

export default function LibraryContentCard({ post }) {
  const isBlog = post.type === "blog";
  const count = post.purchasedUnitIds.length;
  const total = post.premiumPartCount;
  const validCount = Number.isSafeInteger(total) && total > 0 && count <= total;
  const unit = isBlog ? "sections" : "regions";
  const label = validCount
    ? count === total
      ? `All ${unit} unlocked`
      : `${count} of ${total} ${unit} unlocked`
    : `${count} ${unit} unlocked`;
  const date = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(post.lastPurchasedAt));

  return (
    <article className="library-card">
      <div className="library-card-media">
        <Image
          src={post.media.src}
          alt={post.media.alt}
          fill
          sizes="(max-width: 650px) 100vw, (max-width: 900px) 50vw, 33vw"
        />
      </div>
      <div className="library-card-body">
        <p className="library-card-type">
          {isBlog ? "BLOG" : "IMAGE"} <span> / </span>{" "}
          {post.category.toUpperCase()}
        </p>
        <h3>{post.title}</h3>
        <p className="library-card-creator">By {post.creator.name}</p>
        <div className="library-card-ownership">
          <LockKeyholeOpen size={15} aria-hidden="true" />
          <span>{label}</span>
        </div>
        {validCount && (
          <div
            className="library-progress"
            role="progressbar"
            aria-label={`${label}, ownership progress`}
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={count}
          >
            <span style={{ width: `${(count / total) * 100}%` }} />
          </div>
        )}
        <p className="library-card-date">Unlocked on {date}</p>
        <button
          className="library-card-action"
          disabled
          title="Reader view is not yet available"
        >
          {isBlog ? "Continue reading" : "View image"}
          <span>Coming soon</span>
        </button>
      </div>
    </article>
  );
}
