export const PROVISIONAL_MIN_PASSWORD_LENGTH = 8;

export function validateField(name, value, values, mode) {
  if (name === "name" && !value.trim()) return "Enter your full name.";
  if (name === "name" && value.trim().length > 80)
    return "Use no more than 80 characters.";
  if (name === "email") {
    if (!value.trim()) return "Enter your email address.";
    if (value.trim().length > 254) return "Use no more than 254 characters.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()))
      return "Enter a valid email address.";
  }
  if (name === "password") {
    if (!value) return "Enter your password.";
    if (value.length > 128) return "Use no more than 128 characters.";
    if (mode === "signup" && value.length < PROVISIONAL_MIN_PASSWORD_LENGTH)
      return `Use at least ${PROVISIONAL_MIN_PASSWORD_LENGTH} characters.`;
  }
  if (name === "confirmPassword") {
    if (!value) return "Confirm your password.";
    if (value !== values.password) return "Passwords do not match.";
  }
  return "";
}

export function validateForm(values, mode) {
  const fields =
    mode === "signup"
      ? ["name", "email", "password", "confirmPassword"]
      : ["email", "password"];
  return Object.fromEntries(
    fields
      .map((name) => [name, validateField(name, values[name], values, mode)])
      .filter(([, error]) => error),
  );
}
