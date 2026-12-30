import { pageMetadata } from "@/lib/metadata";
import Dashboard from "@/features/dashboard/components/Dashboard";

export const metadata = pageMetadata("Content analytics", "Review the performance of your Granula content.", true);

export default function Page() {
  return <Dashboard section="content" />;
}
