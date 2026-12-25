const PREFIX = "granula:image-upload-recovery:v1:";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HASH = /^[0-9a-f]{64}$/;
const bytesToHex = (buffer) =>
  Array.from(new Uint8Array(buffer), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

/** Store a fingerprint only; never persist image bytes, credentials or metadata. */
export async function fingerprintUpload(
  file,
  metadata,
  cryptoApi = globalThis.crypto,
) {
  const fileDigest = bytesToHex(
    await cryptoApi.subtle.digest("SHA-256", await file.arrayBuffer()),
  );
  const input = JSON.stringify({
    fileDigest,
    name: file.name,
    type: file.type,
    title: metadata.title,
    description: metadata.description,
    category: metadata.category,
  });
  return bytesToHex(
    await cryptoApi.subtle.digest("SHA-256", new TextEncoder().encode(input)),
  );
}
export function readUploadRecovery(storage, userId) {
  const raw = storage.getItem(PREFIX + userId);
  if (!raw) return null;
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error(
      "The upload recovery record is unreadable. Check Studio before starting a new upload.",
    );
  }
  if (
    !UUID.test(data.key || "") ||
    !HASH.test(data.payloadHash || "") ||
    !Number.isSafeInteger(data.createdAt) ||
    (data.contentId != null && !UUID.test(data.contentId))
  )
    throw new Error(
      "The upload recovery record is invalid. Check Studio before starting a new upload.",
    );
  return {
    key: data.key,
    payloadHash: data.payloadHash,
    createdAt: data.createdAt,
    contentId: data.contentId || null,
  };
}
export function saveUploadRecovery(storage, userId, record) {
  storage.setItem(
    PREFIX + userId,
    JSON.stringify({
      key: record.key,
      payloadHash: record.payloadHash,
      createdAt: record.createdAt,
      contentId: record.contentId || null,
    }),
  );
}
export function clearUploadRecovery(storage, userId) {
  storage.removeItem(PREFIX + userId);
}
