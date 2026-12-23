"use client";
import Navbar from "./Navbar";
import AppNavbar from "./AppNavbar";
import { useAuth } from "@/hooks/useAuth";

export default function PlatformNavbar() {
  const { user, status, refreshUser } = useAuth();
  if (status === "loading")
    return (
      <header
        className="nav"
        aria-label="Loading navigation"
        aria-busy="true"
      />
    );
  if (status === "error")
    return (
      <header className="nav">
        <div className="nav-inner">
          <span role="status">Unable to verify your session.</span>
          <button onClick={() => refreshUser().catch(() => {})}>
            Try again
          </button>
        </div>
      </header>
    );
  return user ? <AppNavbar user={user} /> : <Navbar />;
}
