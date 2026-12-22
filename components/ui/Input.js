import { CircleAlert } from "lucide-react";

export default function Input({
  id,
  label,
  error,
  description,
  leading,
  trailing,
  className = "",
  ...props
}) {
  const descriptionId = description ? `${id}-description` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className={`auth-field ${className}`}>
      <label htmlFor={id}>{label}</label>
      <div className="auth-input-wrap">
        {leading && <span className="auth-input-leading">{leading}</span>}
        <input
          id={id}
          className={leading ? "has-leading" : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            [descriptionId, errorId].filter(Boolean).join(" ") || undefined
          }
          {...props}
        />
        {trailing}
      </div>
      {description && (
        <p className="auth-help" id={descriptionId}>
          {description}
        </p>
      )}
      {error && (
        <p className="auth-error" id={errorId}>
          <CircleAlert className="ui-icon" size={14} aria-hidden="true" />{" "}
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
