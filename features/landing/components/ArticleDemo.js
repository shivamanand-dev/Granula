import Arrow from "@/components/ui/Arrow";

export default function ArticleDemo({ unlocked, setUnlocked }) {
  return (
    <article className="article-demo">
      <div className="tiny-label">
        MINDFUL LIVING &nbsp; / &nbsp; 6 MIN READ
      </div>
      <h3>The Art of Slowing Down</h3>
      <div className="author">
        <span className="avatar">A</span>
        <span>
          By Anika Rao <small>Writer & observer</small>
        </span>
      </div>
      <p>
        Somewhere along the way, we started measuring our days by how much we
        could fit into them. But a meaningful life isn’t necessarily a busy one.
      </p>
      <p>
        There is a quiet kind of beauty in paying attention: to the morning
        light, a familiar street, or a conversation without an ending in mind.
      </p>
      <div className={"premium " + (unlocked ? "revealed" : "")}>
        <p>
          Slowing down is not about doing less for its own sake. It is about
          making room for the things that make us feel most alive, and choosing
          to be present for them.
        </p>
        {!unlocked && (
          <div className="premium-overlay">
            <span className="lock">?</span>
            <strong>A little more to discover</strong>
            <button
              className="button dark small"
              onClick={() => setUnlocked(true)}
            >
              Unlock for ?19 <Arrow />
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
