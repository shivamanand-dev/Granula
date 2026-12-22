"use client";
import { useState } from "react";
import Link from "next/link";
import { Menu, Plus, X } from "lucide-react";
import Brand from "./Brand";
import ProfileDropdown from "./ProfileDropdown";
import Button from "@/components/ui/Button";
import { PLATFORM_NAVIGATION } from "@/config/navigation.config";
import { usePathname } from "next/navigation";

export default function AppNavbar({ user }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  return (
    <header className="nav">
      <div className="nav-inner">
        <Brand />
        <nav className="desktop-nav" aria-label="Platform navigation">
          {PLATFORM_NAVIGATION.map((item) =>
            item.disabled ? (
              <span
                className="platform-disabled"
                key={item.label}
                aria-disabled="true"
                title="Coming soon"
              >
                {item.label}
              </span>
            ) : (
              <Link
                key={item.label}
                href={item.href}
                aria-current={pathname === item.href ? "page" : undefined}
              >
                {item.label}
              </Link>
            ),
          )}
        </nav>
        <div className="platform-actions">
          <Button
            className="small"
            disabled
            leadingIcon={Plus}
            title="Coming soon"
          >
            Create
          </Button>
          <ProfileDropdown user={user} />
        </div>
        <button
          className="menu-button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>
      {open && (
        <nav className="mobile-nav" aria-label="Mobile platform navigation">
          {PLATFORM_NAVIGATION.map((item) =>
            item.disabled ? (
              <span
                key={item.label}
                className="platform-disabled"
                aria-disabled="true"
              >
                {item.label} - Coming soon
              </span>
            ) : (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            ),
          )}
          <span className="platform-disabled" aria-disabled="true">
            Create - Coming soon
          </span>
          <div className="mobile-profile">
            <ProfileDropdown user={user} />
          </div>
        </nav>
      )}
    </header>
  );
}
