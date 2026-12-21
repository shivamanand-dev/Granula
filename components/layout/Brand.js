import { BRAND } from "@/config/brand.config";
import Link from "next/link";
export default function Brand() {
  return (
    <Link className="brand" href="/" aria-label={`${BRAND.name} home`}>
      <span className="brand-mark">
        <i />
        <i />
        <i />
        <i />
      </span>
      {BRAND.name}
      <span className="brand-dot">.</span>
    </Link>
  );
}
