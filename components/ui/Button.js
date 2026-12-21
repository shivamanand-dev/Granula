export default function Button({
  children,
  loading = false,
  className = "",
  disabled,
  ...props
}) {
  return (
    <button
      className={`button dark ${className}`}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <span className="auth-spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}
