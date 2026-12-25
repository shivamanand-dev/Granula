import DashboardShell from "@/features/dashboard/components/DashboardShell";
import "@/features/dashboard/dashboard.css";
export default function Layout({ children }) {
  return <DashboardShell>{children}</DashboardShell>;
}
