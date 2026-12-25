import { Suspense } from "react";
import ContentReader from "@/features/reader/components/ContentReader";
import "@/features/reader/reader.css";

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
