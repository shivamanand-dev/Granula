"use client";
import { useEffect, useRef, useState } from "react";
import { Sparkles, ShieldCheck, RefreshCw, X } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { getWallet } from "./wallet.service";
import { reconcileAnalysisIntent, analysisErrorMessage, pollAnalysisRecovery, retireSettledAnalysis, readAnalysisIntent } from "./ai.service";
import { getCurrentUser } from "@/lib/api/auth";
import "./wallet.css";
export default function AIConfirmation({ onClose, onConfirm, canGenerate = false }) {
  const { user, status, authContext } = useAuth();
  const ref = useRef(null);
  const [values, setValues] = useState(null);
  const [error, setError] = useState(false);
  const [recovery, setRecovery] = useState(null);
  const [checking, setChecking] = useState(false);
  const [consent, setConsent] = useState(null);
  useEffect(() => { const node = ref.current; node.showModal(); return () => { if (node.open) node.close(); }; }, []);
  useEffect(() => {
    if (status !== "authenticated" || !user?.id || !authContext) return;
    const controller = new AbortController();
    Promise.all([getWallet("summary", { context: authContext, signal: controller.signal }), getWallet("pricing", { context: authContext, signal: controller.signal })]).then(([wallet, pricing]) => { if (!controller.signal.aborted) setValues({ wallet, pricing, context: authContext, user: user.id }); }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [status, user?.id, authContext]);
  useEffect(() => {
    if (status !== "authenticated" || !user?.id || !authContext) return;
    const controller = new AbortController();
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      try { const intent = readAnalysisIntent(localStorage, user.id); setRecovery({ user: user.id, context: authContext, result: intent ? { intent, usage: null } : null }); }
      catch (problem) { setError(analysisErrorMessage(problem)); }
    });
    const sleep = (ms, signal) => new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, ms);
      signal.addEventListener("abort", () => { clearTimeout(timer); reject(new Error("Cancelled")); }, { once: true });
    });
    pollAnalysisRecovery({ signal: controller.signal, sleep,
      lookup: (signal) => reconcileAnalysisIntent(localStorage, user.id, authContext, undefined, signal),
      onUpdate: ({ result, error: problem }) => {
        if (controller.signal.aborted) return;
        if (result) setRecovery({ result, user: user.id, context: authContext });
        if (problem) setError(problem.status === 404 ? "The earlier request is not yet visible. Its outcome is unknown; keep this record and contact support if it remains missing." : analysisErrorMessage(problem));
        else if (result) setError(false);
      },
    });
    return () => controller.abort();
  }, [status, user?.id, authContext]);
  async function markResponseLost() {
    if (!user?.id || !authContext || checking || !navigator.locks?.request) return;
    setChecking(true); setConsent(null);
    try {
      await retireSettledAnalysis({ storage: localStorage, userId: user.id, context: authContext, responseLost: true, verifySession: getCurrentUser, withLock: (name, action) => navigator.locks.request(name, { mode: "exclusive" }, action) });
      setRecovery({ user: user.id, context: authContext, result: null }); setError(false);
    } catch (problem) { setError(analysisErrorMessage(problem)); } finally { setChecking(false); }
  }
  async function refreshStatus() {
    setConsent(null);
    if (!user?.id || !authContext || checking) return;
    setChecking(true);
    try {
      const [wallet, pricing, result] = await Promise.all([getWallet("summary", { context: authContext }), getWallet("pricing", { context: authContext }), reconcileAnalysisIntent(localStorage, user.id, authContext)]);
      setValues({ wallet, pricing, context: authContext, user: user.id });
      setRecovery({ result, user: user.id, context: authContext }); setError(false);
      window.dispatchEvent(new Event("granula:wallet-refresh"));
    } catch (problem) { setError(analysisErrorMessage(problem)); } finally { setChecking(false); }
  }
  const current = values?.context === authContext && values?.user === user?.id ? values : null;
  const consentToken = current ? JSON.stringify([current.user, current.context, current.pricing.maximum_gc, current.pricing.billing, current.pricing.rates]) : null;
  return (
    <dialog ref={ref} className="wallet-ai-dialog" aria-labelledby="ai-confirmation-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <header className="wallet-ai-header"><span className="wallet-ai-icon"><Sparkles size={20} aria-hidden="true" /></span><div><span className="wallet-ai-eyebrow">CREATOR TOOLS</span><h2 id="ai-confirmation-title">AI Monetization</h2></div><button type="button" className="wallet-ai-close" onClick={onClose} aria-label="Close dialog"><X size={18} /></button></header>
      <p>Discover passages or regions worth monetizing, with suggestions you can review and choose.</p>
      {error ? <p role="alert">{typeof error === "string" ? error : "Wallet pricing is unavailable. Try again later."}</p> : !current ? <p role="status">Loading wallet and pricing?</p> : <>
        <div className="wallet-ai-metrics"><div><span>Available balance</span><strong>{current.wallet.available_gc.toLocaleString("en-IN")} GC</strong></div><div><span>Maximum reservation</span><strong>{current.pricing.maximum_gc.toLocaleString("en-IN")} GC</strong></div></div>
        {current.wallet.available_gc < current.pricing.maximum_gc && <p role="status" className="wallet-ai-warning">Insufficient credits for the maximum reservation.</p>}
        <p className="wallet-ai-explanation"><strong>How billing works.</strong> The server calculates the final charge and releases unused credits. Empty or invalid results may still incur a charge.</p>
      </>}
      <div className="wallet-ai-privacy"><ShieldCheck size={18} aria-hidden="true" /><p><strong>Your content and privacy.</strong> Saved content, including premium passages or regions, may be processed by the configured AI provider.</p></div>
      <p className="wallet-ai-status" role="status"><span aria-hidden="true" />{canGenerate ? "Available for review" : "Generation currently unavailable ? Manual selection is available"}</p>
      {canGenerate && current && <label className="wallet-ai-consent"><input type="checkbox" checked={!!consentToken && consent === consentToken} onChange={(event) => setConsent(event.target.checked ? consentToken : null)} /> I consent to AI processing and the displayed maximum reservation.</label>}
      {recovery?.user === user?.id && recovery.context === authContext && recovery.result && <p role="status">{recovery.result.usage ? `Previous request status: ${recovery.result.usage.status}. Review wallet usage before continuing.` : "A previous request has no matching usage record yet. Its outcome is unconfirmed; do not submit again."}</p>}
      {recovery?.user === user?.id && recovery.context === authContext && recovery.result?.usage?.status === "settled" && <div><p role="status">Billing is settled. The recommendation response is not recovered by the wallet. If it is no longer available, mark it lost before starting a new request.</p><button type="button" disabled={checking} onClick={markResponseLost}>Mark response lost</button></div>}
      {recovery?.result?.usage?.status === "review" && <p>Billing is under review. Contact support and refresh later; do not submit another request.</p>}
      <button type="button" className="wallet-ai-refresh" disabled={checking} onClick={refreshStatus}><RefreshCw size={15} aria-hidden="true" />{checking ? "Refreshing?" : "Refresh Wallet"}</button>
      <div className="wallet-ai-actions"><button type="button" onClick={onClose}>Cancel</button><button type="button" className="wallet-ai-primary" disabled={!canGenerate || !current || !consentToken || consent !== consentToken || checking || !!error || recovery?.user !== user?.id || recovery?.context !== authContext || !!recovery?.result || current.wallet.available_gc < current.pricing.maximum_gc} onClick={() => onConfirm?.()}>Generate Recommendations</button></div>
    </dialog>
  );
}
