import Arrow from "@/components/ui/Arrow";
import { Sparkles } from "lucide-react";

export default function AIRecommendation() {
  return (
    <div className="recommend">
      <span className="spark">
        <Sparkles className="ui-icon" size={16} aria-hidden="true" />
      </span>
      <small>AI INSIGHT</small>
      <strong>A moment worth highlighting</strong>
      <p>This section may offer something special to your readers.</p>
      <div>
        SUGGESTED PRICE <b>&#8377;19</b>
      </div>
      <button disabled>
        Review suggestion <Arrow size={12} />
      </button>
      <small>You’re always in control</small>
    </div>
  );
}
