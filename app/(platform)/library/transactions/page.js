import { pageMetadata } from "@/lib/metadata";
import Transactions from "@/features/reader/components/Transactions";
import "@/features/reader/reader.css";

export const metadata = pageMetadata("Transactions", "Review your Granula purchases and transactions.", true);

export default function Page() {
  return <Transactions />;
}
