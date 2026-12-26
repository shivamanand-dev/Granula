const PREFIX = "granula:blog-create-recovery:v1:";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function fingerprintBlog(body, cryptoApi = globalThis.crypto) {
  const bytes = await cryptoApi.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(body)),
  );
  return Array.from(new Uint8Array(bytes), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
export function readBlogRecovery(storage, userId) {
  const raw = storage.getItem(PREFIX + userId);
  if (!raw) return null;
  let item;
  try {
    item = JSON.parse(raw);
  } catch {
    throw new Error(
      "Draft recovery information is unreadable. Check Studio before starting another draft.",
    );
  }
  if (
    !UUID.test(item.key || "") ||
    !/^[0-9a-f]{64}$/.test(item.payloadHash || "") ||
    !Number.isSafeInteger(item.createdAt) ||
    !Array.isArray(item.blockIds) ||
    !item.blockIds.every((id) => UUID.test(id)) ||
    (item.contentId !== null && !UUID.test(item.contentId || ""))
  )
    throw new Error(
      "Draft recovery information is invalid. Check Studio before starting another draft.",
    );
  return {
    key: item.key,
    payloadHash: item.payloadHash,
    createdAt: item.createdAt,
    blockIds: item.blockIds,
    contentId: item.contentId,
  };
}
export function saveBlogRecovery(storage, userId, item) {
  storage.setItem(
    PREFIX + userId,
    JSON.stringify({
      key: item.key,
      payloadHash: item.payloadHash,
      createdAt: item.createdAt,
      blockIds: item.blockIds,
      contentId: item.contentId ?? null,
    }),
  );
}
export function clearBlogRecovery(storage, userId) {
  storage.removeItem(PREFIX + userId);
}
