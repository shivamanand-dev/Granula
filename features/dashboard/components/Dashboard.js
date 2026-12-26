"use client";
import { useState } from "react";
import Link from "next/link";
import {
  Eye,
  FileText,
  Image as ImageIcon,
  LockKeyholeOpen,
  Wallet,
  ArrowUpRight,
} from "lucide-react";
import { useAnalytics } from "../hooks/useAnalytics";
import { presetRange, sumDaily, formatINR, utcToday } from "../utils/analytics";
import { dateRangeValid } from "@/features/reader/services/account.service";
import { UUID } from "@/features/reader/services/content.service";
import TrendChart from "./TrendChart";
import { useAuth } from "@/hooks/useAuth";
import { dashboardAccess } from "../utils/dashboardAccess";
import DismissibleAlert from "@/components/ui/DismissibleAlert";

const number = new Intl.NumberFormat("en-IN");
function ErrorState({ message, retry }) {
  return (
    <DismissibleAlert key={message}>
      {message}{" "}
      <button type="button" onClick={retry}>
        Try again
      </button>
      {message.includes("session has expired") && (
        <>
          {" "}
          · <Link href="/login">Sign in</Link>
        </>
      )}
    </DismissibleAlert>
  );
}
function Skeleton({ label }) {
  return (
    <div className="dash-skeleton" role="status">
      <span className="dash-sr-only">{label}</span>
      <i />
      <i />
      <i />
    </div>
  );
}
function PageHeader({ title, description }) {
  return (
    <header className="dash-page-header">
      <span className="dash-kicker">CREATOR ANALYTICS</span>
      <h1>{title}</h1>
      <p>{description}</p>
    </header>
  );
}
function MetricCard({ icon: Icon, label, value, accent, scope }) {
  return (
    <article className={`dash-metric dash-metric-${accent}`}>
      <div className="dash-metric-head">
        <span>{label}</span>
        <span className="dash-metric-icon">
          <Icon size={19} aria-hidden="true" />
        </span>
      </div>
      <strong>{value}</strong>
      <small>{scope}</small>
    </article>
  );
}
function Metrics({ metrics, earningsOnly = false, period }) {
  return (
    <div className="dash-metrics">
      {!earningsOnly && (
        <MetricCard
          icon={Eye}
          label="Lifetime views"
          value={number.format(metrics.views)}
          accent="views"
          scope="All time"
        />
      )}
      <MetricCard
        icon={LockKeyholeOpen}
        label="Paid unlocks"
        value={number.format(metrics.paid_unlocks)}
        accent="unlocks"
        scope="All time"
      />
      <MetricCard
        icon={Wallet}
        label="Lifetime earnings"
        value={formatINR(metrics.earnings_minor)}
        accent="earnings"
        scope="All time"
      />
      {earningsOnly && (
        <MetricCard
          icon={ChartIcon}
          label="Period earnings"
          value={period ? formatINR(period.earnings_minor) : "Unavailable"}
          accent="views"
          scope="Selected period"
        />
      )}
    </div>
  );
}
function ChartIcon(props) {
  return <Eye {...props} />;
}

function DateRange({ range, setRange }) {
  const [from, setFrom] = useState(range.from),
    [to, setTo] = useState(range.to),
    [preset, setPreset] = useState("30"),
    [error, setError] = useState("");
  function select(value) {
    setPreset(value);
    setError("");
    if (value !== "custom") {
      const next = presetRange(Number(value));
      setFrom(next.from);
      setTo(next.to);
      setRange(next);
    }
  }
  return (
    <div className="dash-range">
      <label>
        Period{" "}
        <select value={preset} onChange={(event) => select(event.target.value)}>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
          <option value="90">Last 90 days</option>
          <option value="custom">Custom range</option>
        </select>
      </label>
      {preset === "custom" && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!from || !to || !dateRangeValid(from, to)) {
              setError(
                "Choose both dates, no later than today, within 90 days.",
              );
              return;
            }
            setError("");
            setRange({ from, to });
          }}
        >
          <label>
            From{" "}
            <input
              type="date"
              max={utcToday()}
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </label>
          <label>
            To{" "}
            <input
              type="date"
              max={utcToday()}
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </label>
          <button type="submit" className="button outline small">
            Apply
          </button>
        </form>
      )}
      {error && <DismissibleAlert key={error}>{error}</DismissibleAlert>}
    </div>
  );
}

function PerformanceTable({ variant = "full" }) {
  const [page, setPage] = useState(1),
    [type, setType] = useState(""),
    [status, setStatus] = useState("");
  const resource = useAnalytics("performance", { page, type, status });
  const snapshot = variant === "snapshot";
  const selection = variant === "selection";
  return (
    <section className="dash-panel">
      <div className="dash-panel-header">
        <div>
          <span className="dash-kicker">
            {selection ? "CHOOSE A PUBLICATION" : "YOUR CONTENT"}
          </span>
          <h2>
            {snapshot
              ? "Recently updated content"
              : selection
                ? "Select a publication"
                : variant === "earnings"
                  ? "Earnings by publication"
                  : "Content performance"}
          </h2>
          <p>Lifetime performance · ordered by most recently updated.</p>
        </div>
        {snapshot && (
          <Link className="dash-text-link" href="/dashboard/content">
            View all <ArrowUpRight size={15} />
          </Link>
        )}
      </div>
      {!snapshot && (
        <div className="dash-table-filters">
          <label>
            Type{" "}
            <select
              value={type}
              onChange={(event) => {
                setType(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All types</option>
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
              }}
            >
              <option value="">All statuses</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="unpublished">Unpublished</option>
            </select>
          </label>
        </div>
      )}
      {resource.loading ? (
        <Skeleton label="Loading content performance" />
      ) : resource.error ? (
        <ErrorState message={resource.error} retry={resource.retry} />
      ) : !resource.data?.results.length ? (
        <div className="dash-state">
          No content matches these filters.{" "}
          <Link href="/studio">Open Studio</Link>
        </div>
      ) : (
        <>
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Content</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Views</th>
                  <th>Paid unlocks</th>
                  <th>Earnings</th>
                  <th>
                    <span className="dash-sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {(snapshot
                  ? resource.data.results.slice(0, 5)
                  : resource.data.results
                ).map((item) => (
                  <tr key={item.content_id}>
                    <td data-label="Content">
                      <span className="dash-content-name">
                        <span className="dash-content-icon">
                          {item.type === "image" ? (
                            <ImageIcon size={16} />
                          ) : (
                            <FileText size={16} />
                          )}
                        </span>
                        <strong>{item.title}</strong>
                      </span>
                    </td>
                    <td data-label="Type">{item.type}</td>
                    <td data-label="Status">
                      <span
                        className={`dash-status dash-status-${item.status}`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td data-label="Views">
                      {number.format(item.metrics.views)}
                    </td>
                    <td data-label="Paid unlocks">
                      {number.format(item.metrics.paid_unlocks)}
                    </td>
                    <td data-label="Earnings">
                      {formatINR(item.metrics.earnings_minor)}{" "}
                      <small>({item.mode})</small>
                    </td>
                    <td data-label="Action">
                      <Link
                        className="dash-text-link"
                        href={`/dashboard/sections/${item.content_id}`}
                      >
                        View sections <ArrowUpRight size={14} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!snapshot && (
            <div className="dash-pagination">
              <span>
                {number.format(resource.data.count)} results · Page{" "}
                {resource.data.page}
              </span>
              <div>
                <button
                  disabled={!resource.data.previous_page}
                  onClick={() => setPage(resource.data.previous_page)}
                >
                  Previous
                </button>
                <button
                  disabled={!resource.data.next_page}
                  onClick={() => setPage(resource.data.next_page)}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function TrendPage({ earningsOnly }) {
  const [range, setRange] = useState(() => presetRange(30));
  const resource = useAnalytics("dashboard", range);
  let totals = null;
  try {
    if (resource.data?.daily.length) totals = sumDaily(resource.data.daily);
  } catch {
    totals = null;
  }
  return (
    <main className="dash-content">
      <div className="dash-title-row">
        <PageHeader
          title={earningsOnly ? "Your earnings" : "Your creative impact"}
          description={
            earningsOnly
              ? "A clear view of your recorded earnings."
              : "Understand how your creative work performs."
          }
        />
        <DateRange range={range} setRange={setRange} />
      </div>
      {resource.loading ? (
        <>
          <div className="dash-metrics">
            <Skeleton label="Loading lifetime metrics" />
            <Skeleton label="Loading lifetime metrics" />
            <Skeleton label="Loading lifetime metrics" />
          </div>
          <Skeleton label="Loading performance chart" />
        </>
      ) : resource.error ? (
        <ErrorState message={resource.error} retry={resource.retry} />
      ) : !totals && resource.data?.daily.length ? (
        <ErrorState
          message="The daily totals could not be calculated safely."
          retry={resource.retry}
        />
      ) : (
        <>
          <p className="dash-mode">
            {resource.data.mode === "test" ? "Test mode" : "Mock mode"} ·
            Reported range: {resource.data.trend_from} to{" "}
            {resource.data.trend_to} (UTC)
          </p>
          <Metrics
            metrics={resource.data.lifetime}
            earningsOnly={earningsOnly}
            period={totals}
          />
          <TrendChart
            daily={resource.data.daily}
            initialMetric={earningsOnly ? "earnings_minor" : "views"}
            fixed={earningsOnly}
          />
          <section className="dash-panel dash-period">
            <div>
              <span className="dash-kicker">SELECTED PERIOD</span>
              <h2>Period summary</h2>
              <p>
                {totals
                  ? "These totals cover the displayed date range."
                  : "Daily data is unavailable for this range."}
              </p>
            </div>
            <div className="dash-period-values">
              <div>
                <strong>{totals ? number.format(totals.views) : "—"}</strong>
                <span>Views</span>
              </div>
              <div>
                <strong>
                  {totals ? number.format(totals.paid_unlocks) : "—"}
                </strong>
                <span>Paid unlocks</span>
              </div>
              <div>
                <strong>
                  {totals ? formatINR(totals.earnings_minor) : "—"}
                </strong>
                <span>Earnings</span>
              </div>
            </div>
          </section>
          {earningsOnly && resource.data.lifetime.earnings_minor === 0 && (
            <div className="dash-state">
              No recorded earnings yet. Purchasing is currently unavailable.
            </div>
          )}
        </>
      )}
      <PerformanceTable variant={earningsOnly ? "earnings" : "snapshot"} />
    </main>
  );
}

function SectionDetail({ contentId }) {
  const valid = UUID.test(contentId || "");
  const resource = useAnalytics("detail", { contentId }, valid);
  if (!valid)
    return (
      <main className="dash-content">
        <PageHeader
          title="Section performance"
          description="Explore individual section results."
        />
        <div className="dash-state" role="alert">
          Invalid publication identifier.{" "}
          <Link href="/dashboard/sections">Choose a publication</Link>
        </div>
      </main>
    );
  return (
    <main className="dash-content">
      <PageHeader
        title="Section performance"
        description="Lifetime performance for each monetized section."
      />
      <Link
        className="dash-text-link dash-back-link"
        href="/dashboard/sections"
      >
        ← Choose another publication
      </Link>
      {resource.loading ? (
        <Skeleton label="Loading section performance" />
      ) : resource.error ? (
        <ErrorState message={resource.error} retry={resource.retry} />
      ) : (
        resource.data && (
          <>
            <section className="dash-panel dash-publication">
              <span className="dash-kicker">
                {resource.data.type} · {resource.data.status} ·{" "}
                {resource.data.mode} mode
              </span>
              <h2>{resource.data.title}</h2>
              <p>Publication-level metrics · all time</p>
              <div className="dash-period-values">
                <div>
                  <strong>{number.format(resource.data.metrics.views)}</strong>
                  <span>Views</span>
                </div>
                <div>
                  <strong>
                    {number.format(resource.data.metrics.paid_unlocks)}
                  </strong>
                  <span>Paid unlocks</span>
                </div>
                <div>
                  <strong>
                    {formatINR(resource.data.metrics.earnings_minor)}
                  </strong>
                  <span>Earnings</span>
                </div>
              </div>
            </section>
            <section className="dash-panel">
              <div className="dash-panel-header">
                <div>
                  <h2>Individual sections</h2>
                  <p>Current prices and historical earnings are independent.</p>
                </div>
              </div>
              {!resource.data.sections.length ? (
                <div className="dash-state">No monetized sections yet.</div>
              ) : (
                <div className="dash-table-wrap">
                  <table className="dash-table">
                    <thead>
                      <tr>
                        <th>Section</th>
                        <th>Current price</th>
                        <th>Paid unlocks</th>
                        <th>Lifetime earnings</th>
                      </tr>
                    </thead>
                    <tbody>
                      {resource.data.sections.map((item, index) => (
                        <tr key={item.section_id}>
                          <td data-label="Section">
                            <span className="dash-content-name">
                              <span className="dash-content-icon">
                                {item.kind === "image_region" ? (
                                  <ImageIcon size={16} />
                                ) : (
                                  <FileText size={16} />
                                )}
                              </span>
                              <strong>
                                {item.kind === "image_region"
                                  ? "Region"
                                  : "Text section"}{" "}
                                {index + 1}
                              </strong>
                            </span>
                          </td>
                          <td data-label="Current price">
                            {item.current_price_minor === null
                              ? "Unpriced"
                              : formatINR(item.current_price_minor)}
                          </td>
                          <td data-label="Paid unlocks">
                            {number.format(item.paid_unlocks)}
                          </td>
                          <td data-label="Lifetime earnings">
                            {formatINR(item.earnings_minor)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )
      )}
    </main>
  );
}

function DashboardContent({ section, contentId }) {
  if (section === "overview" || section === "earnings")
    return <TrendPage earningsOnly={section === "earnings"} />;
  if (section === "sections" && contentId)
    return <SectionDetail contentId={contentId} />;
  return (
    <main className="dash-content">
      <PageHeader
        title={
          section === "sections" ? "Section performance" : "Content performance"
        }
        description={
          section === "sections"
            ? "Choose a publication to see its individual section results."
            : "See how each of your publications performs over time."
        }
      />
      <PerformanceTable
        variant={section === "sections" ? "selection" : "full"}
      />
    </main>
  );
}

export default function Dashboard({ section, contentId }) {
  const { status, user, authContext, refreshUser } = useAuth();
  const access = dashboardAccess(status, user);
  if (access === "loading")
    return (
      <main className="dash-auth" role="status">
        Restoring your session...
      </main>
    );
  if (access === "error")
    return (
      <main className="dash-auth" role="alert">
        <h1>Unable to restore your session</h1>
        <p>Please try again to view your analytics.</p>
        <button
          type="button"
          className="button outline"
          onClick={() => refreshUser().catch(() => {})}
        >
          Try again
        </button>
      </main>
    );
  if (access !== "ready")
    return (
      <main className="dash-auth">
        <h1>Creator dashboard</h1>
        <p>Sign in to view your analytics.</p>
        <Link href="/login" className="button dark">
          Log in
        </Link>
      </main>
    );
  return (
    <DashboardContent
      key={`${user.id}:${authContext}`}
      section={section}
      contentId={contentId}
    />
  );
}
