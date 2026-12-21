import Arrow from "@/components/ui/Arrow";
import Heading from "@/components/ui/Heading";
import { Demo } from "./Demo";
export default function MonetizationDemo() {
  return (
    <section className="section wrap" id="demo">
      <Heading
        eyebrow="MONETIZATION, REIMAGINED"
        title={
          <>
            Not everything needs <em>a paywall.</em>
          </>
        }
      >
        Keep your content accessible while giving readers the freedom to unlock
        the parts they value most.
      </Heading>
      <Demo />
    </section>
  );
}
