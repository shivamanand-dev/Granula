import { pageMetadata } from "@/lib/metadata";
import { Suspense } from "react";
import Dashboard from "@/features/dashboard/components/Dashboard";

export const metadata = pageMetadata("Section performance", "Review detailed performance for your content sections.", true);

async function Detail({ params }) {
  const { id } = await params;
  return <Dashboard section="sections" contentId={id} />;
}
export default function Page({ params }) {
  return (
    <Suspense
      fallback={
        <main className="dash-content" role="status">
          Loading section performance...
        </main>
      }
    >
      <Detail params={params} />
    </Suspense>
  );
}
