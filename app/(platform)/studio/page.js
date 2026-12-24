import ImageStudio from "@/features/image/components/ImageStudio";
import "@/features/image/studio.css";

export const metadata = {
  title: "Image studio",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <ImageStudio />;
}
