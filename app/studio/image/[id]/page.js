import { pageMetadata } from "@/lib/metadata";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/features/auth/services/session";
import ImageEditorGate from "@/features/image/components/ImageEditorGate";
import "@/features/image/image-editor.css";

export const metadata = pageMetadata("Edit image", "Edit your image in Granula Studio.", true);

async function ProtectedEditor({ params }) {
  const { id: contentId } = await params;
  const session = await getSession();
  if (!session?.user) redirect("/login");
  return <ImageEditorGate contentId={contentId} />;
}
export default function Page({ params }) {
  return (
    <Suspense fallback={<main role="status">Loading editor...</main>}>
      <ProtectedEditor params={params} />
    </Suspense>
  );
}
