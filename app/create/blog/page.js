import { BRAND } from "@/config/brand.config";
import { Suspense } from "react";
import BlogEditor from "@/features/blog-editor/components/BlogEditor";
import "@/features/blog-editor/editor.css";
import "@/features/blog-editor/integration.css";

export const metadata = {
  title: `Create a blog | ${BRAND.name}`,
  robots: { index: false, follow: false },
};

async function Editor({ searchParams }) {
  const { from } = await searchParams;
  return <BlogEditor returnTo={from === "library" ? "/library" : "/studio"} />;
}

export default function BlogEditorPage({ searchParams }) {
  return (
    <Suspense fallback={<main role="status">Loading your blog...</main>}>
      <Editor searchParams={searchParams} />
    </Suspense>
  );
}
