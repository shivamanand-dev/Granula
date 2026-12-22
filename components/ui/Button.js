export default function Button({
  children,
  loading = false,
  className = "",
  disabled,
  variant = "dark",
  leadingIcon: LeadingIcon,
  trailingIcon: TrailingIcon,
  ...props
}) {
  return (
    <button
      className={`button ${variant} ${className}`}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <span className="auth-spinner" aria-hidden="true" />}
      {!loading && LeadingIcon && (
        <LeadingIcon className="ui-icon" size={16} aria-hidden="true" />
      )}
      <span>{children}</span>
      {!loading && TrailingIcon && (
        <TrailingIcon className="ui-icon" size={16} aria-hidden="true" />
      )}
    </button>
  );
}
