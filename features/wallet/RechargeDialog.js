"use client";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Wallet, X } from "lucide-react";
import { apiRequest } from "../../lib/api/client";
import { getWallet } from "./wallet.service";
import { rechargeAmount, rechargeReady, readRechargeIntent, prepareRecharge, getRecharge, verifyRecharge, finishRecharge } from "./recharge.service";
import { loadTestCheckout } from "./razorpay";

const lock = (name, action) => navigator.locks.request(name, { mode: "exclusive" }, action);
export default function RechargeDialog({ userId, context, summary, pricing, onClose }) {
  const dialog = useRef(null); const busy = useRef(false); const alive = useRef(true); const callbackUsed = useRef(false);
  const [amount, setAmount] = useState("100"); const [ready, setReady] = useState(false); const [intent, setIntent] = useState(null); const [status, setStatus] = useState(null); const [message, setMessage] = useState(""); const [working, setWorking] = useState(false); const [success, setSuccess] = useState(null);
  function restoreDialog() {
    if (alive.current && dialog.current && !dialog.current.open) dialog.current.showModal();
  }
  useEffect(() => {
    const node = dialog.current; node.showModal(); alive.current = true;
    const controller = new AbortController();
    queueMicrotask(() => { if (controller.signal.aborted) return; try { const saved = readRechargeIntent(localStorage, userId); setIntent(saved); if (saved) setAmount(String(saved.amount)); } catch { setMessage("The saved recharge cannot be verified. Contact support."); } });
    Promise.all([apiRequest("/config", { signal: controller.signal }), getWallet("pricing", { context, signal: controller.signal })]).then(([config, prices]) => { if (!controller.signal.aborted) setReady(rechargeReady(config.data, prices) && !!navigator.locks?.request); }).catch(() => { if (!controller.signal.aborted) setReady(false); });
    return () => { alive.current = false; controller.abort(); if (node.open) node.close(); };
  }, [userId, context]);
  async function refresh(record = intent) {
    if (!record?.id) { if (alive.current) setMessage("Order creation is unconfirmed. Resume the same request or contact support; do not start a new recharge."); return; }
    try {
      const result = await getRecharge(record.id, { context });
      if (result.amount_minor !== record.amount * 100) throw new Error("Amount mismatch");
      if (alive.current) { setStatus(result); setMessage(""); }
      if (["succeeded", "failed"].includes(result.status)) {
        await finishRecharge({ storage: localStorage, userId, context, intent: record, result, withLock: lock });
        if (alive.current) { setIntent(null); setStatus(null); if (result.status === "succeeded") setSuccess(result); else setMessage("The recharge failed. You may start a new attempt."); }
      }
      return result;
    } catch { if (alive.current) setMessage("Could not confirm recharge status. Refresh again or contact support; do not create another order."); return null; }
  }
  useEffect(() => {
    if (!intent?.id || ["succeeded", "failed", "review_required"].includes(status?.status)) return;
    let cancelled = false; let timer; let count = 0;
    const run = async () => { if (cancelled) return; const result = await refresh(intent); if (!cancelled && result && ["creating", "pending", "verifying"].includes(result.status) && ++count < 8) timer = setTimeout(run, Math.min(15000, 2000 * (2 ** count))); };
    timer = setTimeout(run, 2000);
    return () => { cancelled = true; clearTimeout(timer); };
    // Refresh is bound to the authenticated dialog and this durable order.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent?.id, status?.status]);
  async function start() {
    if (busy.current || !ready) return;
    const inr = rechargeAmount(amount); if (!inr) return;
    busy.current = true; setWorking(true); setMessage("");
    try {
      await loadTestCheckout();
      const prepared = await prepareRecharge({ userId, context, amount: inr, expectedRate: pricing.coins_per_inr, storage: localStorage, withLock: lock, key: crypto.randomUUID() });
      if (!alive.current) return;
      setIntent(prepared.intent); setStatus(prepared.result);
      if (!prepared.checkout) { setMessage("Recharge is being processed. Refresh its status before trying again."); await refresh(prepared.intent); return; }
      callbackUsed.current = false;
      const checkout = new window.Razorpay({ key: prepared.checkout.key_id, order_id: prepared.checkout.order_id, amount: prepared.checkout.amount_minor, currency: "INR", modal: { ondismiss: () => { restoreDialog(); if (alive.current) setMessage("Checkout closed. Payment status must be confirmed by the server."); refresh(prepared.intent); } }, handler: async (payload) => {
        if (callbackUsed.current) return; callbackUsed.current = true;
        try { await verifyRecharge(prepared.intent, payload, context); } catch { if (alive.current) setMessage("Verification could not be confirmed. Check the recharge status."); } finally { await refresh(prepared.intent); restoreDialog(); }
      } });
      // Native modal dialogs occupy the browser's top layer, above the checkout iframe.
      if (dialog.current?.open) dialog.current.close();
      checkout.open();
    } catch (error) {
      restoreDialog();
      try { if (alive.current) setIntent(readRechargeIntent(localStorage, userId)); } catch { /* Keep the request blocked if local state is unreadable. */ }
      if (error.code === "PRICING_CHANGED" && alive.current) window.dispatchEvent(new Event("granula:wallet-refresh"));
      if (alive.current) setMessage(error.message || "Recharge could not be confirmed. Check status before trying again.");
    } finally { busy.current = false; if (alive.current) setWorking(false); }
  }
  const value = rechargeAmount(amount); const estimate = value && Number.isSafeInteger(value * pricing.coins_per_inr) ? value * pricing.coins_per_inr : null;
  return <dialog ref={dialog} className="wallet-ai-dialog recharge-dialog" aria-labelledby="recharge-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
    {success ? <div className="recharge-success" role="status">
      <span className="recharge-success-icon"><CheckCircle2 size={30} aria-hidden="true" /></span>
      <h2 id="recharge-title">Recharge successful</h2>
      <p>Your payment of <strong>₹{(success.amount_minor / 100).toLocaleString("en-IN")}</strong> has been confirmed.</p>
      <p><strong>{success.expected_gc.toLocaleString("en-IN")} GC</strong> has been credited to your wallet.</p>
      <div className="wallet-ai-actions"><button type="button" className="wallet-ai-primary" onClick={onClose}>Done</button></div>
    </div> : <>
    <header className="wallet-ai-header"><span className="wallet-ai-icon"><Wallet size={20} /></span><div><span className="wallet-ai-eyebrow">RAZORPAY TEST MODE</span><h2 id="recharge-title">Recharge wallet</h2></div><button className="wallet-ai-close" type="button" onClick={onClose} aria-label="Close"><X size={18} /></button></header>
    <p>Available balance: <strong>{summary.available_gc.toLocaleString("en-IN")} GC</strong> · 1 INR = {pricing.coins_per_inr.toLocaleString("en-IN")} GC</p>
    {!ready && <p role="status">Test recharge is unavailable. Check payment readiness or try again later.</p>}
    {intent && <p role="status">Existing recharge: {status?.status?.replaceAll("_", " ") || "awaiting confirmation"}. {status?.status === "review_required" ? "Contact support before attempting another payment." : "Check its status before starting another payment."}</p>}
    <div className="recharge-presets">{[50, 100, 250, 500].map((preset) => <button type="button" key={preset} disabled={!!intent} aria-pressed={String(preset) === amount} onClick={() => setAmount(String(preset))}>₹{preset}</button>)}</div>
    <label className="recharge-label">Recharge amount (INR)<input type="number" min="1" max="10000" step="1" inputMode="numeric" value={amount} disabled={!!intent} onChange={(event) => setAmount(event.target.value)} /></label>
    {!value && <p role="status">Enter a whole amount from ₹1 to ₹10,000.</p>}
    <div className="wallet-ai-metrics"><div><span>Payment amount</span><strong>{value ? `₹${value.toLocaleString("en-IN")}` : "—"}</strong></div><div><span>Estimated credits</span><strong>{estimate === null ? "—" : `${estimate.toLocaleString("en-IN")} GC`}</strong></div></div>
    <p>Final credits and payment status are confirmed by the server. No credits are added when checkout closes.</p>
    {message && <p role="status">{message}</p>}
    <div className="wallet-ai-actions"><button type="button" onClick={onClose}>Close</button>{intent?.id && <button type="button" onClick={() => refresh()}>Refresh status</button>}<button type="button" className="wallet-ai-primary" disabled={!ready || !value || working || !!intent?.opened || ["verifying", "review_required", "succeeded", "failed"].includes(status?.status)} onClick={start}>{working ? "Preparing…" : intent ? "Resume same request" : "Continue to payment"}</button></div>
    </>}
  </dialog>;
}
