import { pageMetadata } from "@/lib/metadata";
import Dashboard from "@/features/dashboard/components/Dashboard";

export const metadata = pageMetadata("Earnings", "Track your earnings on Granula.", true);

export default function Page() {
  return <Dashboard section="earnings" />;
}
