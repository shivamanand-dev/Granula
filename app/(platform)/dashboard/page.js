import { pageMetadata } from "@/lib/metadata";
import Dashboard from "@/features/dashboard/components/Dashboard";

export const metadata = pageMetadata("Dashboard", "View your creator performance on Granula.", true);

export default function Page() {
  return <Dashboard section="overview" />;
}
