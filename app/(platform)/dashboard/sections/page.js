import { pageMetadata } from "@/lib/metadata";
import Dashboard from "@/features/dashboard/components/Dashboard";

export const metadata = pageMetadata("Section analytics", "Explore the performance of your content sections.", true);

export default function Page() {
  return <Dashboard section="sections" />;
}
