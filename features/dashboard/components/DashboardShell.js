"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  ChartNoAxesCombined,
  ChevronLeft,
  ChevronRight,
  Compass,
  Grid2X2,
  Image,
  LayoutDashboard,
  Menu,
  X,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import Tooltip from "@/components/ui/Tooltip";

const analytics = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/content", label: "Content Performance", icon: BarChart3 },
  { href: "/dashboard/sections", label: "Section Performance", icon: Grid2X2 },
  { href: "/dashboard/earnings", label: "Earnings", icon: ChartNoAxesCombined },
];
const workspace = [
  { href: "/library", label: "My Library", icon: BookOpen },
  { href: "/studio", label: "Studio", icon: Image },
  { href: "/explore", label: "Explore", icon: Compass },
];

function Navigation({ collapsed, close }) {
  const pathname = usePathname();
  function links(items) {
    return items.map(({ href, label, icon: Icon }) => {
      const active =
        href === "/dashboard"
          ? pathname === href
          : pathname === href || pathname.startsWith(`${href}/`);
      const link = (props = {}) => (
        <Link
          {...props}
          href={href}
          onClick={close}
          className="dash-nav-link"
          aria-current={active ? "page" : undefined}
        >
          <Icon size={19} aria-hidden="true" />
          <span>{label}</span>
        </Link>
      );
      return collapsed ? (
        <Tooltip key={href} title={label}>
          {link}
        </Tooltip>
      ) : (
        <div key={href}>{link()}</div>
      );
    });
  }
  return (
    <nav aria-label="Creator dashboard navigation">
      <p className="dash-nav-heading">Analytics</p>
      {links(analytics)}
      <p className="dash-nav-heading">Workspace</p>
      {links(workspace)}
    </nav>
  );
}
function Drawer({ close }) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    node.showModal();
    return () => {
      if (node.open) node.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="dash-drawer"
      aria-label="Dashboard navigation"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <div className="dash-drawer-head">
        <strong>Creator workspace</strong>
        <button
          type="button"
          aria-label="Close dashboard navigation"
          onClick={close}
        >
          <X size={20} />
        </button>
      </div>
      <Navigation close={close} />
    </dialog>
  );
}
export default function DashboardShell({ children }) {
  const { status, user, authContext, refreshUser } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const trigger = useRef(null);
  function closeDrawer() {
    setDrawer(false);
    requestAnimationFrame(() => trigger.current?.focus());
  }
  if (status === "loading")
    return (
      <main className="dash-auth" role="status">
        Restoring your session...
      </main>
    );
  if (status === "error")
    return (
      <main className="dash-auth" role="alert">
        <h1>Unable to restore your session</h1>
        <p>Please try again to view your analytics.</p>
        <button
          type="button"
          className="button outline"
          onClick={() => refreshUser().catch(() => {})}
        >
          Try again
        </button>
      </main>
    );
  if (status !== "authenticated" || !user?.id)
    return (
      <main className="dash-auth">
        <h1>Creator dashboard</h1>
        <p>Sign in to view your analytics.</p>
        <Link href="/login" className="button dark">
          Log in
        </Link>
      </main>
    );
  return (
    <div
      className={`dashboard-layout${collapsed ? " is-collapsed" : ""}`}
      key={`${user.id}:${authContext}`}
    >
      <aside className="dash-sidebar">
        <div className="dash-sidebar-top">
          <span className="dash-brand-mark">
            <ChartNoAxesCombined size={19} />
          </span>
          <div className="dash-sidebar-title">
            <strong>Creator workspace</strong>
            <span>Your analytics</span>
          </div>
        </div>
        <Navigation collapsed={collapsed} />
        <button
          className="dash-collapse"
          type="button"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((value) => !value)}
        >
          {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          <span>Collapse sidebar</span>
        </button>
      </aside>
      <div className="dashboard-main">
        <div className="dash-mobile-bar">
          <button
            ref={trigger}
            type="button"
            onClick={() => setDrawer(true)}
            aria-label="Open dashboard navigation"
            aria-haspopup="dialog"
          >
            <Menu size={20} /> <span>Creator workspace</span>
          </button>
        </div>
        {children}
      </div>
      {drawer && <Drawer close={closeDrawer} />}
    </div>
  );
}
