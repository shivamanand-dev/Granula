import chevronRight from "./svg/chevron-right.svg";

export default function Arrow() {
  return (
    <span
      aria-hidden="true"
      style={{
        display: "inline-block",
        width: 24,
        height: 24,
        flexShrink: 0,
        backgroundColor: "currentColor",
        maskImage: `url(${chevronRight.src})`,
        maskSize: "contain",
        maskRepeat: "no-repeat",
      }}
    />
  );
}
