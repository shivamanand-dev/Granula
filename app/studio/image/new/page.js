import { pageMetadata } from "@/lib/metadata";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/features/auth/services/session";
import ImageEditorGate from "@/features/image/components/ImageEditorGate";
import "@/features/image/image-editor.css";

export const metadata = pageMetadata("Create an image", "Prepare an image for publication on Granula.", true);

async function ProtectedEditor() {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  return <ImageEditorGate />;
}
export default function Page() {
  return (
    <Suspense fallback={<main role="status">Loading editor...</main>}>
      <ProtectedEditor />
    </Suspense>
  );
}
