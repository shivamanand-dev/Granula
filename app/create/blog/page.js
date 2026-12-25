import { BRAND } from "@/config/brand.config";
import BlogEditor from "@/features/blog-editor/components/BlogEditor";
import "@/features/blog-editor/editor.css";
import "@/features/blog-editor/integration.css";

export const metadata = {
  title: `Create a blog | ${BRAND.name}`,
  robots: { index: false, follow: false },
};

export default function BlogEditorPage() {
  return <BlogEditor />;
}
