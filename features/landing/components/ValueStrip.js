import Arrow from "@/components/ui/Arrow";
import Heading from "@/components/ui/Heading";
export default function ValueStrip() {
  return (
    <div className="value-strip">
      <div className="wrap value-inner">
        <span>? &nbsp; Pay per section</span>
        <span>
          <Arrow /> &nbsp; Creator-controlled pricing
        </span>
        <span>? &nbsp; AI-powered insights</span>
        <span>? &nbsp; No subscriptions</span>
      </div>
    </div>
  );
}
