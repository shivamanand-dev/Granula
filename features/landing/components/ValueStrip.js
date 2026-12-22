import { Layers2, Tag, Sparkles, CircleSlash } from "lucide-react";

const items = [
  { icon: Layers2, label: "Pay per section" },
  { icon: Tag, label: "Creator-controlled pricing" },
  { icon: Sparkles, label: "AI-powered insights" },
  { icon: CircleSlash, label: "No subscriptions" },
];

export default function ValueStrip() {
  return (
    <div className="value-strip">
      <div className="wrap value-inner">
        {items.map(({ icon: Icon, label }) => (
          <span className="value-item" key={label}>
            <Icon className="ui-icon" size={16} aria-hidden="true" />
            <span>{label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
