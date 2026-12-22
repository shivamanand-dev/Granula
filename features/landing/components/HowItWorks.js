import Arrow from "@/components/ui/Arrow";
import Heading from "@/components/ui/Heading";
import { MousePointer2, Sparkles } from "lucide-react";
export default function HowItWorks() {
  return (
    <section className="section how-section" id="how">
      <div className="wrap">
        <Heading
          eyebrow="SIMPLE BY DESIGN"
          title={
            <>
              Create. Select. <em>Earn.</em>
            </>
          }
        >
          A little more freedom for your creativity, in three simple steps.
        </Heading>
        <div className="steps">
          <div className="step">
            <div className="step-visual step-one">
              <div className="mini-paper">
                <span>YOUR NEXT STORY</span>
                <b>
                  Ideas worth
                  <br />
                  <em>sharing.</em>
                </b>
                <i />
                <i />
                <i />
              </div>
              <div className="mini-image" />
            </div>
            <div className="step-number">
              01 <span>--------</span>
            </div>
            <h3>Create your content</h3>
            <p>
              Write an article or upload an image and share your work with your
              audience.
            </p>
          </div>
          <div className="step">
            <div className="step-visual step-two">
              <div className="select-paper">
                <i />
                <i />
                <div>
                  <Sparkles className="ui-icon" size={12} aria-hidden="true" />{" "}
                  SELECTED SECTION
                </div>
                <i />
                <i />
              </div>
              <span className="select-cursor">
                <MousePointer2
                  className="ui-icon"
                  size={24}
                  aria-hidden="true"
                />
              </span>
            </div>
            <div className="step-number">
              02 <span>--------</span>
            </div>
            <h3>Select what is valuable</h3>
            <p>
              Choose the sections you want to monetize, with intelligent
              recommendations from AI.
            </p>
          </div>
          <div className="step">
            <div className="step-visual step-three">
              <div className="price-card">
                <span>YOUR CONTENT, YOUR PRICE</span>
                <b>&#8377; 19.00</b>
                <div>
                  Set price <Arrow />
                </div>
              </div>
            </div>
            <div className="step-number">
              03 <span>--------</span>
            </div>
            <h3>Set your price</h3>
            <p>
              Decide what each section is worth and let readers unlock it
              individually.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
