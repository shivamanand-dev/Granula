"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { getWallet } from "./wallet.service";
export default function WalletBalance() {
  const { user, status, authContext } = useAuth();
  const [balance, setBalance] = useState(null);
  useEffect(() => {
    if (status !== "authenticated" || !user?.id || !authContext) return;
    const controller = new AbortController();
    const refresh = () => getWallet("summary", { context: authContext, signal: controller.signal }).then((value) => { if (!controller.signal.aborted) setBalance({ userId: user.id, context: authContext, value: value.available_gc }); }).catch(() => { if (!controller.signal.aborted) setBalance(null); });
    refresh(); window.addEventListener("focus", refresh); window.addEventListener("granula:wallet-refresh", refresh);
    return () => { controller.abort(); window.removeEventListener("focus", refresh); window.removeEventListener("granula:wallet-refresh", refresh); };
  }, [status, user?.id, authContext]);
  if (status !== "authenticated" || !user?.id) return null;
  return <Link href="/wallet" className="wallet-nav" aria-label="Open wallet">{balance?.userId === user.id && balance.context === authContext ? `${balance.value.toLocaleString("en-IN")} GC` : "Wallet"}</Link>;
}
