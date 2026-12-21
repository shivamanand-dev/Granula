import Arrow from "@/components/ui/Arrow";
import Heading from "@/components/ui/Heading";
export default function AudienceBenefits() {
  return (
    <section className="section wrap" id="creators">
      <Heading
        eyebrow="A LITTLE MORE POSSIBILITY"
        title={
          <>
            Better for both sides
            <br />
            of <em>the story.</em>
          </>
        }
      />
      <div className="benefits">
        <div className="benefit creator">
          <span className="benefit-label">01 / FOR CREATORS</span>
          <div className="benefit-symbol">?</div>
          <h3>
            Your creativity.
            <br />
            <em>Your terms.</em>
          </h3>
          <p>Make more room for your work to work for you.</p>
          <ul>
            <li>Monetize individual sections.</li>
            <li>Set your own prices.</li>
            <li>Keep introductory content accessible.</li>
            <li>Use AI to discover monetization opportunities.</li>
          </ul>
          <a href="#demo">
            See how it works <Arrow />
          </a>
        </div>
        <div className="benefit reader">
          <span className="benefit-label">02 / FOR READERS</span>
          <div className="benefit-symbol">?</div>
          <h3>
            Pay for what
            <br />
            <em>matters.</em>
          </h3>
          <p>Find the ideas and perspectives worth a little more.</p>
          <ul>
            <li>Explore content before purchasing.</li>
            <li>Unlock only the sections you want.</li>
            <li>Avoid mandatory subscriptions.</li>
            <li>Support creators through individual purchases.</li>
          </ul>
          <a href="#discover">
            Explore content <Arrow />
          </a>
        </div>
      </div>
    </section>
  );
}
