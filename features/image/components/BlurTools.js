import { Scan, Sparkles } from "lucide-react";

export default function BlurTools({
  manualActive,
  manualDisabled,
  onManual,
  aiOpen,
  onAi,
}) {
  return (
    <>
      <button
        type="button"
        className="image-blur-tool"
        aria-pressed={manualActive}
        disabled={manualDisabled}
        onClick={onManual}
      >
        <Scan size={16} aria-hidden="true" /> Manual Blur
      </button>
      <button
        type="button"
        className="image-blur-tool image-ai"
        aria-pressed={aiOpen}
        onClick={onAi}
      >
        <Sparkles size={16} aria-hidden="true" /> AI Blur
      </button>
    </>
  );
}
