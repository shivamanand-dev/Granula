import Link from "next/link";
import { BRAND } from "@/config/brand.config";
import { EditorialGrid, MasonryGrid } from "./PostCard";

export default function GuestFeedOverlay({ type, returnTo }) {
  const Grid = type === "blog" ? EditorialGrid : MasonryGrid;
  const destination = encodeURIComponent(returnTo);
  return (
    <div className="guest-gate">
      <div className="guest-placeholders" aria-hidden="true">
        <Grid imageOnly={type === "image"}>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((index) => (
            <div
              className={`guest-placeholder placeholder-${index % 4}`}
              key={index}
            >
              <div />
              <span />
              <span />
            </div>
          ))}
        </Grid>
      </div>
      <div className="guest-gate-content">
        <h2>Login to explore more.</h2>
        <p>Keep discovering. Find something worth unlocking.</p>
        <Link className="button dark" href={`/login?returnTo=${destination}`}>
          Log in
        </Link>
        <span>
          New to {BRAND.name}?{" "}
          <Link href={`/signup?returnTo=${destination}`}>Sign up</Link>
        </span>
      </div>
    </div>
  );
}
