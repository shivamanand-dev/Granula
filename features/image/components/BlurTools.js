import { Scan, Sparkles } from "lucide-react";
import Tooltip from "@/components/ui/Tooltip";

export default function BlurTools({
  manualActive,
  manualDisabled,
  onManual,
  aiOpen,
  onAi,
  toolbarDisabled = false,
  aiUnavailable = true,
}) {
  const manualTemporarilyDisabled = true;
  return (
    <>
      <Tooltip
        title="Manual Blur"
        description="Select the parts of your image you want to hide and set a price for each region."
        supportingText="You choose what to monetize."
        icon={Scan}
        disabledTrigger={toolbarDisabled || manualDisabled || manualTemporarilyDisabled}
      >
        {(tooltipProps) => (
          <button
            type="button"
            className="image-blur-tool"
            aria-pressed={manualActive}
            disabled={manualDisabled || manualTemporarilyDisabled}
            onClick={onManual}
            {...tooltipProps}
          >
            <Scan size={16} aria-hidden="true" /> Manual Blur
          </button>
        )}
      </Tooltip>
      <Tooltip
        title="AI Blur"
        description="Let AI suggest valuable parts of your image to hide, along with recommended prices."
        supportingText="You review and approve every suggestion."
        note={
          aiUnavailable
            ? "AI recommendations are currently unavailable."
            : undefined
        }
        icon={Sparkles}
        disabledTrigger={toolbarDisabled || aiUnavailable}
      >
        {(tooltipProps) => (
          <button
            type="button"
            className="image-blur-tool image-ai"
            aria-pressed={aiOpen}
            disabled={aiUnavailable}
            onClick={onAi}
            {...tooltipProps}
          >
            <Sparkles size={16} aria-hidden="true" /> AI Blur
          </button>
        )}
      </Tooltip>
    </>
  );
}
