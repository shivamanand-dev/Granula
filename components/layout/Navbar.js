"use client";
import { useState } from "react";
import Brand from "./Brand";
import Link from "next/link";
import Arrow from "@/components/ui/Arrow";
import { Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  return (
    <header className="nav">
      <div className="nav-inner">
        <Brand />
        <nav className="desktop-nav" aria-label="Main navigation">
          <Link
            href="/explore"
            aria-current={pathname === "/explore" ? "page" : undefined}
          >
            Explore
          </Link>
          <Link href="/#how">How it works</Link>
          <Link href="/#creators">For creators</Link>
        </nav>
        <div className="nav-actions">
          <Link href="/login" className="login">
            Log in
          </Link>
          <Link href="/signup" className="button dark small">
            Get started <Arrow />
          </Link>
        </div>
        <button
          className="menu-button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? (
            <X className="ui-icon" size={24} aria-hidden="true" />
          ) : (
            <Menu className="ui-icon" size={24} aria-hidden="true" />
          )}
        </button>
      </div>
      {open && (
        <nav className="mobile-nav" aria-label="Mobile navigation">
          {[
            ["Explore", "/explore"],
            ["How it works", "/#how"],
            ["For creators", "/#creators"],
            ["Try the demo", "/#demo"],
            ["Log in", "/login"],
            ["Get started", "/signup"],
          ].map(([label, url]) => (
            <Link
              key={label}
              href={url}
              aria-current={pathname === url ? "page" : undefined}
              onClick={() => setOpen(false)}
            >
              {label} <Arrow />
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
