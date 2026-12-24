export function validateFile(file) {
  if (
    !file ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    !Number.isSafeInteger(file.size) ||
    file.size <= 0 ||
    file.size > 10 * 1024 * 1024
  )
    return "Choose a non-empty JPEG, PNG or WebP image up to 10 MB.";
  return "";
}
