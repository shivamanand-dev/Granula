import { pageMetadata } from "@/lib/metadata";
import { Suspense } from "react";
import PurchasedSection from "@/features/reader/components/PurchasedSection";
import "@/features/reader/reader.css";

export const metadata = pageMetadata("Purchased section", "View a section you purchased on Granula.", true);

async function Section({ params, searchParams }) {
  const { id } = await params;
  const query = await searchParams;
  return (
    <PurchasedSection
      sectionId={id}
      contentId={query.content}
      kind={query.kind}
    />
  );
}
export default function Page({ params, searchParams }) {
  return (
    <Suspense fallback={<main role="status">Loading section...</main>}>
      <Section params={params} searchParams={searchParams} />
    </Suspense>
  );
}
