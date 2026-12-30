import { pageMetadata } from "@/lib/metadata";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/features/auth/services/session";
import LibraryPage from "@/features/library/components/LibraryPage";
import "@/features/library/library.css";

export const metadata = pageMetadata("My Library", "Find your content and purchases in your Granula library.", true);


async function ProtectedLibrary() {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  return <LibraryPage />;
}

export default function Page() {
  return (
    <Suspense
      fallback={
        <main className="wrap library-loading" role="status">
          Loading your library...
        </main>
      }
    >
      <ProtectedLibrary />
    </Suspense>
  );
}
