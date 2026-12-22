import chevronRight from "./svg/chevron-right.svg";

export default function Arrow({ className = "", size = 16 }) {
  return (
    <span
      aria-hidden="true"
      className={`ui-icon ${className}`}
      style={{
        display: "inline-block",
        width: size,
        height: size,
        flexShrink: 0,
        backgroundColor: "currentColor",
        maskImage: `url(${chevronRight.src})`,
        maskSize: "contain",
        maskRepeat: "no-repeat",
      }}
    />
  );
}
