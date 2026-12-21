import Arrow from "@/components/ui/Arrow";

export default function ImageDemo({ unlocked, setUnlocked }) {
  return (
    <div className="image-demo">
      <div className="image-demo-photo">
        <div className={"image-region " + (unlocked ? "revealed" : "")}>
          {!unlocked && (
            <>
              <span className="lock">?</span>
              <strong>One detail, just for you</strong>
              <button
                className="button light small"
                onClick={() => setUnlocked(true)}
              >
                Unlock for ?29 <Arrow />
              </button>
            </>
          )}
        </div>
      </div>
      <div className="image-caption">
        <span>BEYOND THE BLUE HOUR</span>
        <span>Photography by Rohan Kapoor</span>
      </div>
    </div>
  );
}
