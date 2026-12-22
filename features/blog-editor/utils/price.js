/** Convert a positive decimal rupee amount to integer paise without floating-point arithmetic. */
export function parsePricePaise(input) {
  const text = String(input).trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(text))
    throw new Error("Enter a positive price with at most two decimal places.");
  const [whole, fraction = ""] = text.split(".");
  const paise = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  if (paise <= 0n || paise > BigInt(Number.MAX_SAFE_INTEGER))
    throw new Error("Price must be positive and within the supported range.");
  return Number(paise);
}

export function formatPricePaise(paise) {
  if (!Number.isSafeInteger(paise) || paise < 0)
    throw new Error("Invalid price.");
  return `\u20b9${Math.floor(paise / 100)}${paise % 100 ? `.${String(paise % 100).padStart(2, "0")}` : ""}`;
}
