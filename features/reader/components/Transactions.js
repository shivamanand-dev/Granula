"use client";
import DismissibleAlert from "@/components/ui/DismissibleAlert";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { getCurrentUser } from "@/lib/api/auth";
import { formatPricePaise } from "@/features/blog-editor/utils/price";
import { getTransactions } from "../services/account.service";

function History({ userId }) {
  const [page, setPage] = useState(1),
    [filter, setFilter] = useState(""),
    [data, setData] = useState(null),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const refresh = () => setRetry((value) => value + 1);
    window.addEventListener("granula:purchase-refresh", refresh);
    return () => window.removeEventListener("granula:purchase-refresh", refresh);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const session = await getCurrentUser({ signal: controller.signal });
        if (session.user.id !== userId) throw new Error();
        const result = await getTransactions({
          context: session.context,
          signal: controller.signal,
          page,
          status: filter,
        });
        if (!controller.signal.aborted) {
          setData(result);
          setError("");
        }
      } catch {
        if (!controller.signal.aborted)
          setError("Unable to load transaction history.");
      }
    }
    load();
    return () => controller.abort();
  }, [userId, page, filter, retry]);
  return (
    <main className="wrap reader-page">
      <Link href="/library">← My Library</Link>
      <header className="reader-header">
        <h1>Transaction history</h1>
        <p>Historical payments reported by Granula.</p>
      </header>
      <section className="reader-sections">
        <label>
          Status{" "}
          <select
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
              setPage(1);
              setData(null);
            }}
          >
            <option value="">All</option>
            {[
              "creating",
              "pending",
              "verifying",
              "succeeded",
              "failed",
              "review_required",
            ].map((item) => (
              <option key={item} value={item}>
                {item.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
        {error ? (
          <DismissibleAlert key={error}>
            {error}{" "}
            <button onClick={() => setRetry((v) => v + 1)}>Retry</button>
          </DismissibleAlert>
        ) : !data ? (
          <p role="status">Loading transactions...</p>
        ) : !data.results.length ? (
          <p>No transactions found.</p>
        ) : (
          data.results.map((item) => (
            <div className="reader-section-action" key={item.id}>
              <span>
                {new Date(item.created_at).toLocaleDateString("en-IN", {
                  timeZone: "UTC",
                })}{" "}
                · {item.status.replaceAll("_", " ")}
              </span>
              <strong>{formatPricePaise(item.amount_minor)}</strong>
            </div>
          ))
        )}
        {data && (
          <div className="reader-filters">
            <button
              disabled={!data.previous_page}
              onClick={() => {
                setData(null);
                setPage((v) => v - 1);
              }}
            >
              Previous
            </button>
            <span>Page {page}</span>
            <button
              disabled={!data.next_page}
              onClick={() => {
                setData(null);
                setPage((v) => v + 1);
              }}
            >
              Next
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
export default function Transactions() {
  const { status, user, authContext } = useAuth();
  if (status === "loading")
    return (
      <main className="wrap reader-page" role="status">
        Restoring session...
      </main>
    );
  if (status !== "authenticated" || !user?.id)
    return (
      <main className="wrap reader-page">
        <p>Sign in to see transaction history.</p>
        <Link href="/login">Log in</Link>
      </main>
    );
  return <History key={`${user.id}:${authContext}`} userId={user.id} />;
}
