import { Suspense } from "react";
import ServerBlogEditor from "@/features/blog-editor/components/ServerBlogEditor";
import "@/features/blog-editor/editor.css";
import "@/features/blog-editor/integration.css";

async function Editor({ params }) {
  const { id } = await params;
  return <ServerBlogEditor id={id} />;
}
export default function Page({ params }) {
  return (
    <Suspense fallback={<main role="status">Loading your blog...</main>}>
      <Editor params={params} />
    </Suspense>
  );
}
