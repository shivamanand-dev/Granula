import Brand from "./Brand";
import { BRAND } from "@/config/brand.config";
import Link from "next/link";
export default async function Footer() {
  "use cache";
  return (
    <footer>
      <div className="wrap footer-main">
        <div>
          <Brand />
          <p>
            A better way to value
            <br />
            digital creativity.
          </p>
        </div>
        <div>
          <b>PRODUCT</b>
          <Link href="/explore">Explore</Link>
          <a href="#how">How it works</a>
          <a href="#creators">For creators</a>
        </div>
        <div>
          <b>DISCOVER</b>
          <a href="#demo">Interactive demo</a>
          <a href="#discover">Sample content</a>
        </div>
        <div className="footer-note">
          Made for the stories,
          <br />
          <em>and everything in between.</em>
        </div>
      </div>
      <div className="wrap footer-bottom">
        <span>
          © {new Date().getFullYear()} {BRAND.name}. All rights reserved.
        </span>
        <span>Built for creators. Designed for everyone.</span>
      </div>
    </footer>
  );
}
