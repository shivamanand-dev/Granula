import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata("Create a blog", "Write and prepare a blog for publication on Granula.", true);

﻿import { Suspense } from "react";
import BlogEditor from "@/features/blog-editor/components/BlogEditor";
import "@/features/blog-editor/editor.css";
import "@/features/blog-editor/integration.css";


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
