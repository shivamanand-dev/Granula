import { pageMetadata } from "@/lib/metadata";
import ImageStudio from "@/features/image/components/ImageStudio";
import "@/features/image/studio.css";

export const metadata = pageMetadata("Image Studio", "Manage your creative work in Granula Studio.", true);

export default function Page() {
  return <ImageStudio />;
}
