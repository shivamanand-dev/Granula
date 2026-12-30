import { BRAND } from "@/config/brand.config";

export function pageMetadata(title, description, isPrivate = false) {
  const fullTitle = `${title} | ${BRAND.name}`;
  return {
    title: fullTitle,
    description,
    openGraph: { title: fullTitle, description, siteName: BRAND.name },
    twitter: { card: "summary", title: fullTitle, description },
    ...(isPrivate ? { robots: { index: false, follow: false } } : {}),
  };
}
