"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Wallet, ArrowDownLeft, ArrowUpRight, Sparkles } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { getWallet } from "./wallet.service";
import RechargeDialog from "./RechargeDialog";

function WalletContents({ context, userId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [tab, setTab] = useState("ledger");
  const [rechargeOpen, setRechargeOpen] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all(["summary", "pricing", "ledger", "usage"].map((kind) => getWallet(kind, { context, signal: controller.signal })))
      .then(([summary, pricing, ledger, usage]) => { if (!controller.signal.aborted) { setData({ summary, pricing, ledger, usage }); setError(false); } })
      .catch(() => { if (!controller.signal.aborted) { setData(null); setError(true); } });
    return () => controller.abort();
  }, [context, retry]);
  useEffect(() => {
    const refresh = () => setRetry((value) => value + 1);
    window.addEventListener("granula:wallet-refresh", refresh);
    return () => window.removeEventListener("granula:wallet-refresh", refresh);
  }, []);
  if (error) return <main className="wrap wallet-page"><h1>Wallet unavailable</h1><p>We couldn’t load your wallet. Please try again.</p><button className="button outline" onClick={() => { setError(false); setRetry((n) => n + 1); }}>Try again</button></main>;
  if (!data) return <main className="wrap wallet-page" role="status">Loading your wallet…</main>;
  const { summary, pricing } = data;
  return <main className="wrap wallet-page"><header><span className="eyebrow">YOUR GRANULA COINS</span><h1>Your wallet.</h1><p>Track your credits and AI usage in one place.</p></header>
    <div className="wallet-cards"><section className="wallet-balance"><Wallet size={24} aria-hidden="true" /><p>Available balance</p><strong>{summary.available_gc.toLocaleString("en-IN")} <small>GC</small></strong><span>1 INR = {pricing.coins_per_inr.toLocaleString("en-IN")} GC</span></section>
      <section className="wallet-card"><p>Reserved credits</p><strong>{summary.reserved_gc.toLocaleString("en-IN")} GC</strong><span>Held for pending usage</span></section><section className="wallet-card"><p>Earned credits</p><strong>{summary.earned_gc.toLocaleString("en-IN")} GC</strong><span>From creator sales</span></section></div>
    <p className="wallet-details">Signup credits: {summary.signup_gc.toLocaleString("en-IN")} GC · Recovery balance: {summary.recovery_gc.toLocaleString("en-IN")} GC</p>
    <button type="button" className="recharge-button" onClick={() => setRechargeOpen(true)}>Recharge wallet</button>{rechargeOpen && <RechargeDialog userId={userId} context={context} summary={summary} pricing={pricing} onClose={() => setRechargeOpen(false)} />}<section className="wallet-history"><div className="wallet-tabs" role="group" aria-label="Wallet history"><button aria-pressed={tab === "ledger"} onClick={() => setTab("ledger")}>Wallet history</button><button aria-pressed={tab === "usage"} onClick={() => setTab("usage")}>AI usage</button><button aria-pressed={tab === "recharges"} onClick={() => setTab("recharges")}>Recharges</button></div>
    {tab === "recharges" ? summary.orders.length ? summary.orders.map((item) => <div className="wallet-row" key={item.id}><Wallet size={18} aria-hidden="true" /><div><strong>Recharge · {String(item.status).replaceAll("_", " ")}</strong><span>{item.created}</span></div><b>{Number.isSafeInteger(item.expected_gc) ? `${item.expected_gc.toLocaleString("en-IN")} GC` : "—"}</b></div>) : <p>No recharges yet.</p> : tab === "ledger" ? data.ledger.items.length ? data.ledger.items.map((item) => <div className="wallet-row" key={item.id}>{item.gc >= 0 ? <ArrowDownLeft size={18} aria-hidden="true" /> : <ArrowUpRight size={18} aria-hidden="true" />}<div><strong>{item.kind.replaceAll("_", " ")}</strong><span>{item.created}</span></div><b>{item.gc > 0 ? "+" : ""}{item.gc.toLocaleString("en-IN")} GC</b></div>) : <p>No wallet activity yet.</p> : data.usage.items.length ? data.usage.items.map((item) => <div className="wallet-row" key={item.key}><Sparkles size={18} aria-hidden="true" /><div><strong>{item.source}</strong><span>{item.started} · {item.status.replaceAll("_", " ")}</span></div><b>{item.charge_gc === null ? "Pending" : `${item.charge_gc.toLocaleString("en-IN")} GC`}</b></div>) : <p>No AI usage yet.</p>}</section></main>;
}
export default function WalletPage() {
  const { status, user, authContext } = useAuth();
  if (status === "loading") return <main className="wrap wallet-page" role="status">Restoring session…</main>;
  if (status !== "authenticated" || !user || !authContext) return <main className="wrap wallet-page"><p>Sign in to view your wallet.</p><Link href="/login">Log in</Link></main>;
  return <WalletContents key={`${user.id}:${authContext}`} context={authContext} userId={user.id} />;
}
