import { pageMetadata } from "@/lib/metadata";
import { Suspense } from "react";
import ContentReader from "@/features/reader/components/ContentReader";
import "@/features/reader/reader.css";

export const metadata = pageMetadata("Read content", "Discover and unlock creative content on Granula.");

async function Reader({ params }) {
  const { id } = await params;
  return <ContentReader contentId={id} />;
}

export default function Page({ params }) {
  return (
    <Suspense
      fallback={
        <main className="wrap" role="status">
          Loading content...
        </main>
      }
    >
      <Reader params={params} />
    </Suspense>
  );
}
