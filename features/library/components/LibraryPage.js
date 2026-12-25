"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  FileText,
  Headphones,
  Image as ImageIcon,
  LayoutGrid,
  Library,
  LockKeyholeOpen,
  Search,
  Video,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { getCurrentUser } from "@/lib/api/auth";
import useSlidingIndicator from "@/features/explore/hooks/useSlidingIndicator";
import { LIBRARY_CONFIG, LIBRARY_TYPES } from "../config/library.config";
import { fetchLibraryRecords } from "../services/library.service";
import {
  publicationRecords,
  purchaseRecords,
  selectLibraryItems,
} from "../utils/libraryData";
import LibraryContentCard from "./LibraryContentCard";
import { groupStudioCards } from "@/features/image/utils/studioLayout";

const icons = {
  all: LayoutGrid,
  blog: FileText,
  image: ImageIcon,
  video: Video,
  audio: Headphones,
};
const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});
const EMPTY_ITEMS = [];

function subscribeToLayout(onChange) {
  const phone = window.matchMedia("(max-width: 650px)");
  const tablet = window.matchMedia("(max-width: 900px)");
  phone.addEventListener("change", onChange);
  tablet.addEventListener("change", onChange);
  return () => {
    phone.removeEventListener("change", onChange);
    tablet.removeEventListener("change", onChange);
  };
}

function columnCount() {
  if (window.matchMedia("(max-width: 650px)").matches) return 1;
  if (window.matchMedia("(max-width: 900px)").matches) return 2;
  return 3;
}

function serverColumnCount() {
  return 3;
}

function Skeleton() {
  return (
    <div className="library-grid" aria-hidden="true">
      {[0, 1, 2].map((item) => (
        <div className="library-skeleton" key={item}>
          <div />
          <span />
          <span />
        </div>
      ))}
    </div>
  );
}

function Collection({ userId }) {
  const [view, setView] = useState("publications");
  const [type, setType] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("recent");
  const [visible, setVisible] = useState(LIBRARY_CONFIG.initialPostCount);
  const [state, setState] = useState({
    loading: true,
    items: [],
    context: null,
    view: null,
  });
  const [retry, setRetry] = useState(0);
  const sentinel = useRef(null);
  const columns = useSyncExternalStore(
    subscribeToLayout,
    columnCount,
    serverColumnCount,
  );
  const { containerRef, indicatorRef } = useSlidingIndicator(type);

  useEffect(() => {
    function refresh() {
      if (document.visibilityState !== "visible") return;
      setState((previous) => ({ ...previous, loading: true }));
      setRetry((value) => value + 1);
    }
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const session = await getCurrentUser({ signal: controller.signal });
        if (session.user.id !== userId)
          throw new Error("Your account changed. Please refresh your session.");
        const records = await fetchLibraryRecords(view, {
          context: session.context,
          signal: controller.signal,
        });
        const items =
          view === "publications"
            ? publicationRecords(records, userId)
            : purchaseRecords(records);
        if (!controller.signal.aborted)
          setState({
            loading: false,
            items,
            context: session.context,
            view,
            error: "",
          });
      } catch (error) {
        if (!controller.signal.aborted)
          setState({
            loading: false,
            items: [],
            context: null,
            view,
            error:
              error.status === 401
                ? "Your session expired. Please sign in again."
                : "We couldn't load your library. Please try again.",
          });
      }
    }
    load();
    return () => controller.abort();
  }, [view, userId, retry]);

  const loading = state.view !== view || state.loading;
  const items = loading ? EMPTY_ITEMS : state.items;
  const filtered = useMemo(
    () => selectLibraryItems(items, { type, query, sort, view }),
    [items, type, query, sort, view],
  );
  useEffect(() => {
    const target = sentinel.current;
    if (
      loading ||
      !target ||
      visible >= filtered.length ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          setVisible((count) =>
            Math.min(count + LIBRARY_CONFIG.postsPerLoad, filtered.length),
          );
        }
      },
      { rootMargin: `${LIBRARY_CONFIG.scrollThreshold}px` },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [loading, visible, filtered.length]);
  const summary =
    view === "publications"
      ? [
          [Library, "Published posts", items.length],
          [
            FileText,
            "Published blogs",
            items.filter((item) => item.type === "blog").length,
          ],
          [
            ImageIcon,
            "Published images",
            items.filter((item) => item.type === "image").length,
          ],
        ]
      : [
          [Library, "Purchased posts", items.length],
          [
            LockKeyholeOpen,
            "Unlocked sections",
            items.reduce((sum, item) => sum + item.purchasedUnitIds.length, 0),
          ],
          [
            Wallet,
            "Total spent",
            currency.format(
              items.reduce((sum, item) => sum + item.paidPaise, 0) / 100,
            ),
          ],
        ];
  function resetPage() {
    setVisible(LIBRARY_CONFIG.initialPostCount);
  }
  function changeView(next) {
    if (next === view) return;
    setState((previous) => ({ ...previous, loading: true }));
    setView(next);
    setType("all");
    setQuery("");
    setSort("recent");
    resetPage();
  }
  return (
    <>
      <div className="library-views" role="group" aria-label="Library view">
        <button
          type="button"
          aria-pressed={view === "publications"}
          onClick={() => changeView("publications")}
        >
          My Publications
        </button>
        <button
          type="button"
          aria-pressed={view === "purchases"}
          onClick={() => changeView("purchases")}
        >
          Purchased Content
        </button>
      </div>
      {!loading && !state.error && (
        <section
          className="library-stats"
          aria-label={
            view === "publications"
              ? "Publication statistics"
              : "Purchase statistics"
          }
        >
          {summary.map(([Icon, label, value]) => (
            <div className="library-stat" key={label}>
              <span className="library-stat-icon">
                <Icon size={18} aria-hidden="true" />
              </span>
              <div>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            </div>
          ))}
        </section>
      )}
      {loading && (
        <div className="library-stats-placeholder" role="status">
          Loading collection totals...
        </div>
      )}
      <div className="library-controls">
        <div className="explore-search library-search">
          <Search size={19} aria-hidden="true" />
          <label className="sr-only" htmlFor="library-search">
            Search your library
          </label>
          <input
            id="library-search"
            type="search"
            placeholder="Search your library..."
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              resetPage();
            }}
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery("");
                resetPage();
              }}
            >
              <X size={17} aria-hidden="true" />
            </button>
          )}
        </div>
        <label className="explore-sort">
          <span>Sort by</span>
          <select
            value={sort}
            onChange={(event) => {
              setSort(event.target.value);
              resetPage();
            }}
          >
            <option value="recent">
              {view === "publications"
                ? "Recently published"
                : "Recently unlocked"}
            </option>
            <option value="oldest">
              {view === "publications" ? "Oldest published" : "Oldest unlocked"}
            </option>
            <option value="title-asc">Title: A to Z</option>
            <option value="title-desc">Title: Z to A</option>
          </select>
          <ChevronDown size={14} aria-hidden="true" />
        </label>
      </div>
      <nav
        className="explore-types library-types"
        aria-label="Library content type"
        ref={containerRef}
      >
        {LIBRARY_TYPES.map((item) => {
          const Icon = icons[item.id];
          return (
            <button
              key={item.id}
              type="button"
              disabled={item.disabled}
              aria-pressed={!item.disabled ? type === item.id : undefined}
              title={item.disabled ? "Coming soon" : undefined}
              onClick={() => {
                setType(item.id);
                resetPage();
              }}
            >
              <Icon size={16} aria-hidden="true" />
              {item.label}
              {item.disabled && <span className="coming-soon">Soon</span>}
            </button>
          );
        })}
        <span
          className="explore-type-indicator"
          ref={indicatorRef}
          aria-hidden="true"
        />
      </nav>
      <section
        className="library-collection"
        aria-label={
          view === "publications" ? "My publications" : "Purchased content"
        }
        aria-busy={loading}
      >
        <div className="sr-only" role="status" aria-live="polite">
          {loading
            ? "Loading your library"
            : `${Math.min(visible, filtered.length)} of ${filtered.length} posts shown`}
        </div>
        {loading ? (
          <Skeleton />
        ) : state.error ? (
          <div className="library-error" role="alert">
            {state.error}{" "}
            <button
              type="button"
              onClick={() => {
                setState((previous) => ({ ...previous, loading: true }));
                setRetry((value) => value + 1);
              }}
            >
              Try again
            </button>
          </div>
        ) : filtered.length ? (
          <>
            <div className="library-masonry">
              {groupStudioCards(filtered.slice(0, visible), columns).map(
                (posts, index) => (
                  <div className="library-masonry-column" key={index}>
                    {posts.map((post) => (
                      <LibraryContentCard
                        key={post.id}
                        post={post}
                        view={view}
                        context={state.context}
                      />
                    ))}
                  </div>
                ),
              )}
            </div>
            {visible < filtered.length ? (
              <div className="library-end" ref={sentinel}>
                <button
                  className="button outline"
                  type="button"
                  onClick={() =>
                    setVisible((count) => count + LIBRARY_CONFIG.postsPerLoad)
                  }
                >
                  Load more
                </button>
              </div>
            ) : (
              <p className="library-end">You&apos;re all caught up.</p>
            )}
          </>
        ) : (
          <div className="library-empty">
            <span className="library-empty-icon">
              <BookOpen size={26} aria-hidden="true" />
            </span>
            {items.length ? (
              <>
                <h2>Nothing found.</h2>
                <p>Try a different search or content filter.</p>
                <button
                  className="button outline"
                  onClick={() => {
                    setQuery("");
                    setType("all");
                    setSort("recent");
                    resetPage();
                  }}
                >
                  Clear filters
                </button>
              </>
            ) : view === "publications" ? (
              <>
                <h2>You haven&apos;t published anything yet.</h2>
                <p>Visit Studio to continue working on your images.</p>
                <Link href="/studio" className="button dark">
                  Open Studio
                </Link>
              </>
            ) : (
              <>
                <h2>Your collection starts here.</h2>
                <p>Your purchased content will appear here.</p>
                <Link href="/explore" className="button dark">
                  Explore content
                </Link>
              </>
            )}
          </div>
        )}
      </section>
    </>
  );
}

export default function LibraryPage() {
  const { status, user, refreshUser } = useAuth();
  return (
    <main className="wrap library-page">
      <header className="library-header">
        <div>
          <span className="eyebrow">YOUR PERSONAL COLLECTION</span>
          <h1>My Library</h1>
          <p>Your publications and purchased content, all in one place.</p>
        </div>
        <Link
          className="button outline small library-studio-link"
          href="/studio"
        >
          Creator Studio <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </header>
      {status === "authenticated" && user?.id ? (
        <Collection key={user.id} userId={user.id} />
      ) : status === "loading" ? (
        <p className="library-loading" role="status">
          Restoring your session...
        </p>
      ) : status === "guest" ? (
        <div className="library-empty">
          <p>Please sign in to view your library.</p>
          <Link className="button dark" href="/login">
            Sign in
          </Link>
        </div>
      ) : (
        <div className="library-error" role="alert">
          Unable to restore your session.{" "}
          <button onClick={() => refreshUser().catch(() => {})}>
            Try again
          </button>
        </div>
      )}
    </main>
  );
}
