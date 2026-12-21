import Arrow from "@/components/ui/Arrow";

export default function ContentCard({ s, i }) {
  return (
    <article className={"story story-" + i} key={s.title}>
      <div
        className="story-img"
        style={{
          backgroundImage: `url(https://images.unsplash.com/${s.image}?auto=format&fit=crop&w=1000&q=80)`,
        }}
      >
        <span>{s.type}</span>
      </div>
      <div className="story-meta">
        {s.category} <Arrow />
      </div>
      <h3>{s.title}</h3>
      <p>By {s.author}</p>
      <div className="story-bottom">
        <span>? &nbsp; {s.sections} locked sections</span>
        <strong>From ?{s.price}</strong>
      </div>
    </article>
  );
}
