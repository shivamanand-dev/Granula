import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata("Wallet", "Manage your Granula wallet and balance.", true);

import WalletPage from "@/features/wallet/WalletPage";
import "@/features/wallet/wallet.css";
export default function Page() { return <WalletPage />; }
