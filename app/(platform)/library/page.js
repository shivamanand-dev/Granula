import { Suspense } from "react";
import { redirect } from "next/navigation";
import { BRAND } from "@/config/brand.config";
import { getSession } from "@/features/auth/services/session";
import LibraryPage from "@/features/library/components/LibraryPage";
import "@/features/library/library.css";

export const metadata = {
  title: `My Library | ${BRAND.name}`,
  robots: { index: false, follow: false },
};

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
