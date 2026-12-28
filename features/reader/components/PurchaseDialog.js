"use client";
import { useEffect, useRef, useState } from "react";
import { formatPricePaise } from "@/features/blog-editor/utils/price";
import { apiRequest } from "@/lib/api/client";
import { loadTestCheckout, paymentTestReady } from "@/features/wallet/razorpay";
import { readPurchaseIntent, preparePurchase, getPaymentTransaction, verifyPayment, finishPurchase, releaseDismissedPurchase } from "../services/payment.service";

const lock = (name, fn) => navigator.locks.request(name, { mode: "exclusive" }, fn);
export default function PurchaseDialog({ title, creator, type, contentId, userId, context, section, label, onClose, onUnlock, onPriceChange }) {
  const dialog = useRef(null); const alive = useRef(true); const busy = useRef(false); const callbackUsed = useRef(false);
  const [ready, setReady] = useState(false); const [intent, setIntent] = useState(null); const [transaction, setTransaction] = useState(null); const [message, setMessage] = useState(""); const [working, setWorking] = useState(false);
  function restoreDialog() {
    if (alive.current && dialog.current && !dialog.current.open) dialog.current.showModal();
  }
  useEffect(() => {
    const node = dialog.current; node.showModal(); alive.current = true;
    const controller = new AbortController();
    queueMicrotask(() => { if (!controller.signal.aborted) try { setIntent(readPurchaseIntent(localStorage, userId, section.id)); } catch { setMessage("The saved payment cannot be verified. Contact support."); } });
    apiRequest("/config", { signal: controller.signal, redirect: "error" }).then(({ data }) => { if (!controller.signal.aborted) setReady(paymentTestReady(data) && !!navigator.locks?.request); }).catch(() => { if (!controller.signal.aborted) setReady(false); });
    return () => { alive.current = false; controller.abort(); if (node.open) node.close(); };
  }, [userId, section.id]);
  async function refresh(record = intent) {
    if (!record?.id) { if (alive.current) setMessage("Order creation is unconfirmed. Resume the same request or contact support."); return null; }
    try {
      const result = await getPaymentTransaction(record, { context });
      if (alive.current) { setTransaction(result); setMessage(""); }
      if (["succeeded", "failed"].includes(result.status)) {
        await finishPurchase({ storage: localStorage, userId, context, intent: record, transaction: result, withLock: lock });
        if (alive.current) {
          setIntent(null); setTransaction(null);
          if (result.status === "succeeded") { onUnlock(); onClose(); }
          else setMessage("Payment failed. You may start a new attempt.");
        }
      }
      return result;
    } catch { if (alive.current) setMessage("Payment or entitlement is not confirmed. Refresh status or contact support."); return null; }
  }
  useEffect(() => {
    if (!intent?.id || ["succeeded", "failed", "review_required"].includes(transaction?.status)) return;
    let cancelled = false; let timer; let count = 0;
    const poll = async () => { if (cancelled) return; const result = await refresh(intent); if (!cancelled && result && ["creating", "pending", "verifying"].includes(result.status) && ++count < 8) timer = setTimeout(poll, Math.min(15000, 2000 * (2 ** count))); };
    timer = setTimeout(poll, 2000);
    return () => { cancelled = true; clearTimeout(timer); };
    // The dialog is keyed to the account and section.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent?.id, transaction?.status]);
  async function start() {
    if (busy.current || !ready) return;
    busy.current = true; setWorking(true); setMessage("");
    try {
      await loadTestCheckout();
      const result = await preparePurchase({ userId, context, contentId, section, storage: localStorage, withLock: lock, key: crypto.randomUUID() });
      if (!alive.current) return;
      if (result.kind === "access_granted") { onUnlock(); onClose(); return; }
      setIntent(result.intent); setTransaction(result.transaction);
      if (result.kind === "pending") { setMessage("Payment is being processed. Check its status before trying again."); return; }
      callbackUsed.current = false;
      const checkout = new window.Razorpay({ key: result.checkout.key_id, order_id: result.checkout.order_id, amount: result.checkout.amount_minor, currency: "INR", modal: { ondismiss: async () => {
        if (callbackUsed.current) return;
        restoreDialog();
        if (alive.current) setMessage("Checkout closed. Checking the original payment status.");
        try {
          const resumable = await releaseDismissedPurchase({ storage: localStorage, intent: result.intent, context, withLock: lock, mayResume: () => !callbackUsed.current });
          if (resumable && alive.current) { setIntent(resumable); setMessage("Checkout was dismissed. You can explicitly resume the same order."); }
        } catch { /* Keep the intent blocked when status is uncertain. */ }
        await refresh(result.intent);
      } }, handler: async (payload) => {
        if (callbackUsed.current) return; callbackUsed.current = true;
        try { await verifyPayment(result.intent, payload, { context }); } catch { if (alive.current) setMessage("Verification is not confirmed. Check payment status."); } finally { const state = await refresh(result.intent); if (state?.status !== "succeeded") restoreDialog(); }
      } });
      // Native modal dialogs otherwise remain above Razorpay's checkout iframe.
      if (dialog.current?.open) dialog.current.close();
      checkout.open();
    } catch (problem) {
      restoreDialog();
      try { if (alive.current) setIntent(readPurchaseIntent(localStorage, userId, section.id)); } catch { /* Remain blocked on invalid persisted state. */ }
      if (problem.code === "PRICE_CHANGED") { if (alive.current) setMessage("The price changed. Review the updated price before confirming again."); await onPriceChange(); }
      else if (alive.current) setMessage(problem.message || "Payment could not be confirmed. Check its status before trying again.");
    } finally { busy.current = false; if (alive.current) setWorking(false); }
  }
  return <dialog className="reader-dialog" ref={dialog} aria-labelledby="reader-purchase-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <span className="eyebrow">RAZORPAY TEST MODE</span><h2 id="reader-purchase-title">Unlock this section</h2>
    <p><strong>{title}</strong> · {type === "blog" ? "Blog passage" : "Image region"}</p>
    <p>By {creator}</p><p>{section.name || label} · <strong>{formatPricePaise(section.price_minor)}</strong></p>
    <p>Access applies only to this selected section. Payment and access are confirmed by the server.</p>
    {!ready && <p role="status">Test payments are currently unavailable.</p>}
    {intent && <p role="status">Existing payment: {transaction?.status?.replaceAll("_", " ") || "awaiting confirmation"}. {transaction?.status === "review_required" ? "Contact support." : "Check its status before another attempt."}</p>}
    {intent && intent.priceMinor !== section.price_minor && <p role="status">The earlier order is for {formatPricePaise(intent.priceMinor)}; its outcome must be resolved before purchasing at the current price.</p>}
    {message && <p role="status">{message}</p>}
    <div className="reader-filters"><button type="button" className="button outline" onClick={onClose}>Close</button>{intent?.id && <button type="button" className="button outline" onClick={() => refresh()}>Refresh status</button>}<button type="button" className="button dark" disabled={!ready || working || !!intent?.opened || (intent && intent.priceMinor !== section.price_minor) || ["verifying", "review_required", "succeeded", "failed"].includes(transaction?.status)} onClick={start}>{working ? "Preparing…" : intent ? "Resume same request" : "Pay and unlock"}</button></div>
  </dialog>;
}
