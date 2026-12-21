import Arrow from "@/components/ui/Arrow";
import Button from "@/components/ui/Button";
import { LockKeyhole } from "lucide-react";

export default function ImageDemo({ unlocked, setUnlocked }) {
  return (
    <div className="image-demo">
      <div className="image-demo-photo">
        <div className={"image-region " + (unlocked ? "revealed" : "")}>
          {!unlocked && (
            <>
              <LockKeyhole
                className="lock ui-icon"
                size={20}
                aria-hidden="true"
              />
              <strong>One detail, just for you</strong>
              <Button
                variant="light"
                className="small"
                trailingIcon={Arrow}
                onClick={() => setUnlocked(true)}
              >
                Unlock for &#8377;29
              </Button>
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
