"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { getCurrentUser } from "@/lib/api/auth";
import { formatPricePaise } from "@/features/blog-editor/utils/price";
import {
  dateRangeValid,
  getDashboard,
  getPerformance,
  getPerformanceDetail,
} from "../services/account.service";

function DashboardBody({ userId }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [range, setRange] = useState({ from: "", to: "" });
  const [rangeError, setRangeError] = useState("");
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState("");
  const [page, setPage] = useState(1);
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [items, setItems] = useState(null);
  const [listError, setListError] = useState("");
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailError, setDetailError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const session = await getCurrentUser({ signal: controller.signal });
        if (session.user.id !== userId) throw new Error();
        const data = await getDashboard({
          context: session.context,
          signal: controller.signal,
          ...range,
        });
        if (!controller.signal.aborted) {
          setSummary(data);
          setSummaryError("");
        }
      } catch {
        if (!controller.signal.aborted)
          setSummaryError("Unable to load dashboard totals.");
      }
    }
    load();
    return () => controller.abort();
  }, [userId, range, retry]);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const session = await getCurrentUser({ signal: controller.signal });
        if (session.user.id !== userId) throw new Error();
        const data = await getPerformance({
          context: session.context,
          signal: controller.signal,
          page,
          type,
          status,
        });
        if (!controller.signal.aborted) {
          setItems(data);
          setListError("");
        }
      } catch {
        if (!controller.signal.aborted)
          setListError("Unable to load content performance.");
      }
    }
    load();
    return () => controller.abort();
  }, [userId, page, type, status, retry]);
  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    async function load() {
      try {
        const session = await getCurrentUser({ signal: controller.signal });
        if (session.user.id !== userId) throw new Error();
        const data = await getPerformanceDetail(selected, {
          context: session.context,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setDetail(data);
          setDetailError("");
        }
      } catch {
        if (!controller.signal.aborted)
          setDetailError("Unable to load section performance.");
      }
    }
    load();
    return () => controller.abort();
  }, [userId, selected, retry]);
  return (
    <main className="wrap reader-page">
      <Link href="/studio">← Creator Studio</Link>
      <header className="reader-header">
        <span className="eyebrow">YOUR CREATIVE WORK</span>
        <h1>Creator dashboard</h1>
        <p>Performance reported by Granula.</p>
      </header>
      <section className="reader-sections">
        <h2>Lifetime performance</h2>
        {summaryError ? (
          <p role="alert">
            {summaryError}{" "}
            <button onClick={() => setRetry((v) => v + 1)}>Retry</button>
          </p>
        ) : !summary ? (
          <p role="status">Loading totals...</p>
        ) : (
          <div className="reader-metrics">
            <p>
              <strong>{summary.lifetime.views}</strong> Views
            </p>
            <p>
              <strong>{summary.lifetime.paid_unlocks}</strong> Paid unlocks
            </p>
            <p>
              <strong>
                {formatPricePaise(summary.lifetime.earnings_minor)}
              </strong>{" "}
              Earnings
            </p>
          </div>
        )}
        <form
          className="reader-filters"
          onSubmit={(event) => {
            event.preventDefault();
            if (!dateRangeValid(from, to)) {
              setRangeError("Select both dates in a range of at most 90 days.");
              return;
            }
            setRangeError("");
            setSummary(null);
            setRange({ from, to });
          }}
        >
          <label>
            From{" "}
            <input
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </label>
          <label>
            To{" "}
            <input
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </label>
          <button className="button outline small">Apply</button>
        </form>
        {rangeError && <p role="alert">{rangeError}</p>}
        {summary && (
          <>
            <h3>Daily activity</h3>
            <div className="reader-list">
              {summary.daily.map((day) => (
                <p key={day.date}>
                  {day.date} · {day.views} views · {day.paid_unlocks} unlocks ·{" "}
                  {formatPricePaise(day.earnings_minor)}
                </p>
              ))}
            </div>
          </>
        )}
      </section>
      <section className="reader-sections">
        <h2>Content performance</h2>
        <div className="reader-filters">
          <label>
            Type{" "}
            <select
              value={type}
              onChange={(event) => {
                setType(event.target.value);
                setPage(1);
                setItems(null);
              }}
            >
              <option value="">All</option>
              <option value="blog">Blogs</option>
              <option value="image">Images</option>
            </select>
          </label>
          <label>
            Status{" "}
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
                setItems(null);
              }}
            >
              <option value="">All</option>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="unpublished">Unpublished</option>
            </select>
          </label>
        </div>
        {listError ? (
          <p role="alert">
            {listError}{" "}
            <button onClick={() => setRetry((v) => v + 1)}>Retry</button>
          </p>
        ) : !items ? (
          <p role="status">Loading content...</p>
        ) : !items.results.length ? (
          <p>No performance data yet.</p>
        ) : (
          items.results.map((item) => (
            <div className="reader-section-action" key={item.content_id}>
              <span>
                <strong>{item.title}</strong> · {item.status} ·{" "}
                {item.metrics.views} views · {item.metrics.paid_unlocks} unlocks
                · {formatPricePaise(item.metrics.earnings_minor)}
              </span>
              <button
                className="button outline small"
                onClick={() => {
                  setDetail(null);
                  setDetailError("");
                  setSelected(item.content_id);
                }}
              >
                View sections
              </button>
            </div>
          ))
        )}
        {items && (
          <div className="reader-filters">
            <button
              disabled={!items.previous_page}
              onClick={() => {
                setItems(null);
                setPage((v) => v - 1);
              }}
            >
              Previous
            </button>
            <span>Page {page}</span>
            <button
              disabled={!items.next_page}
              onClick={() => {
                setItems(null);
                setPage((v) => v + 1);
              }}
            >
              Next
            </button>
          </div>
        )}
      </section>
      {selected && (
        <section className="reader-sections">
          <h2>Section performance</h2>
          {detailError ? (
            <p role="alert">
              {detailError}{" "}
              <button onClick={() => setRetry((v) => v + 1)}>Retry</button>
            </p>
          ) : !detail || detail.content_id !== selected ? (
            <p role="status">Loading section performance...</p>
          ) : (
            <>
              <h3>{detail.title}</h3>
              {detail.sections.length ? (
                detail.sections.map((section, index) => (
                  <p key={section.section_id}>
                    {section.kind === "text" ? "Section" : "Region"} {index + 1}{" "}
                    · {section.paid_unlocks} paid unlocks ·{" "}
                    {formatPricePaise(section.earnings_minor)}
                  </p>
                ))
              ) : (
                <p>No premium sections.</p>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}
export default function Dashboard() {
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
        <p>Sign in to view your dashboard.</p>
        <Link href="/login">Log in</Link>
      </main>
    );
  return <DashboardBody key={`${user.id}:${authContext}`} userId={user.id} />;
}
