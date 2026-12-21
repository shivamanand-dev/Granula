import Arrow from "@/components/ui/Arrow";

export default function AIRecommendation() {
  return (
    <div className="recommend">
      <span className="spark">?</span>
      <small>AI INSIGHT</small>
      <strong>A moment worth highlighting</strong>
      <p>This section may offer something special to your readers.</p>
      <div>
        SUGGESTED PRICE <b>?19</b>
      </div>
      <button disabled>
        Review suggestion &nbsp; <Arrow />
      </button>
      <small>You’re always in control</small>
    </div>
  );
}
