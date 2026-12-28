"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import Brand from "./Brand";
import WalletBalance from "@/features/wallet/WalletBalance";
import ProfileDropdown from "./ProfileDropdown";
import CreateDropdown from "./CreateDropdown";
import { PLATFORM_NAVIGATION } from "@/config/navigation.config";
import { usePathname } from "next/navigation";

export default function AppNavbar({ user }) {
  const [open, setOpen] = useState(false);
  const [activeMenu, setActiveMenu] = useState(null);
  const pathname = usePathname();
  useEffect(() => {
    queueMicrotask(() => setActiveMenu(null));
  }, [pathname]);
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
                aria-current={
                  pathname === item.href ||
                  (item.href === "/dashboard" &&
                    pathname.startsWith("/dashboard/"))
                    ? "page"
                    : undefined
                }
              >
                {item.label}
              </Link>
            ),
          )}
        </nav>
        <div className="platform-actions">
          <WalletBalance />
          <CreateDropdown
            open={activeMenu === "desktop-create"}
            onOpenChange={(next) =>
              setActiveMenu(next ? "desktop-create" : null)
            }
            onNavigate={() => setActiveMenu(null)}
          />
          <ProfileDropdown
            user={user}
            open={activeMenu === "desktop-profile"}
            onOpenChange={(next) =>
              setActiveMenu(next ? "desktop-profile" : null)
            }
          />
        </div>
        <button
          className="menu-button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => {
            setOpen(!open);
            setActiveMenu(null);
          }}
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
                aria-current={
                  pathname === item.href ||
                  (item.href === "/dashboard" &&
                    pathname.startsWith("/dashboard/"))
                    ? "page"
                    : undefined
                }
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            ),
          )}
          <CreateDropdown
            open={activeMenu === "mobile-create"}
            onOpenChange={(next) =>
              setActiveMenu(next ? "mobile-create" : null)
            }
            onNavigate={() => {
              setActiveMenu(null);
              setOpen(false);
            }}
          />
          <WalletBalance />
          <div className="mobile-profile">
            <ProfileDropdown
              user={user}
              open={activeMenu === "mobile-profile"}
              onOpenChange={(next) =>
                setActiveMenu(next ? "mobile-profile" : null)
              }
            />
          </div>
        </nav>
      )}
    </header>
  );
}
