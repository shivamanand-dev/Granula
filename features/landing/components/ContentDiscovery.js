import Arrow from "@/components/ui/Arrow";
import Heading from "@/components/ui/Heading";
import { stories } from "../data/stories";
import ContentCard from "./ContentCard";
export default function ContentDiscovery() {
  return (
    <section className="section discovery" id="discover">
      <div className="wrap">
        <div className="discovery-head">
          <Heading
            eyebrow="DISCOVER SOMETHING VALUABLE"
            title={
              <>
                Good content deserves
                <br />
                to be <em>discovered.</em>
              </>
            }
          >
            A little inspiration for your next great read or remarkable find.
          </Heading>
          <span className="sample-tag">
            CURATED SAMPLE CONTENT &nbsp; <Arrow />
          </span>
        </div>
        <div className="story-grid">
          {stories.map((s, i) => (
            <ContentCard s={s} i={i} key={s.title} />
          ))}
        </div>
        <div className="center">
          <a className="button outline" href="#demo">
            Try the interactive demo <Arrow />
          </a>
        </div>
      </div>
    </section>
  );
}
