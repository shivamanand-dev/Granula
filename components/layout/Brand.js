import { BRAND } from "@/config/brand.config";
export default function Brand() {
  return (
    <a className="brand" href="#top" aria-label={`${BRAND.name} home`}>
      <span className="brand-mark">
        <i />
        <i />
        <i />
        <i />
      </span>
      {BRAND.name}
      <span className="brand-dot">.</span>
    </a>
  );
}
