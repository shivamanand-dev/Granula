import { Suspense } from "react";
import ServerBlogEditor from "@/features/blog-editor/components/ServerBlogEditor";
import "@/features/blog-editor/editor.css";
import "@/features/blog-editor/integration.css";

async function Editor({ params, searchParams }) {
  const { id } = await params;
  const { from } = await searchParams;
  return <ServerBlogEditor id={id} returnTo={from === "library" ? "/library" : "/studio"} />;
}
export default function Page({ params, searchParams }) {
  return (
    <Suspense fallback={<main role="status">Loading your blog...</main>}>
      <Editor params={params} searchParams={searchParams} />
    </Suspense>
  );
}
