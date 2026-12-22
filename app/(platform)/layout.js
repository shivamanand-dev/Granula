import Navbar from "@/components/layout/Navbar";
import AppNavbar from "@/components/layout/AppNavbar";
import { getSession } from "@/features/auth/services/session";
import "@/features/explore/explore.css";

export default async function PlatformLayout({ children }) {
  const session = await getSession();
  return (
    <>
      {session?.user ? <AppNavbar user={session.user} /> : <Navbar />}{" "}
      {children}
    </>
  );
}
