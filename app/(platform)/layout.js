import PlatformNavbar from "@/components/layout/PlatformNavbar";
import "@/features/explore/explore.css";

export default function PlatformLayout({ children }) {
  return (
    <>
      <PlatformNavbar />
      {children}
    </>
  );
}
