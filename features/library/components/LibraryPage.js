"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
import useSlidingIndicator from "@/features/explore/hooks/useSlidingIndicator";
import { LIBRARY_CONFIG, LIBRARY_TYPES } from "../config/library.config";
import { loadLibrary } from "../services/library.actions";
import LibraryContentCard from "./LibraryContentCard";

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

export default function LibraryPage() {
  const [type, setType] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("recent");
  const [feed, setFeed] = useState({
    posts: [],
    hasMore: false,
    nextCursor: null,
  });
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const sequence = useRef(0);
  const pending = useRef(false);
  const sentinel = useRef(null);
  const { containerRef, indicatorRef } = useSlidingIndicator(type);

  useEffect(() => {
    const request = ++sequence.current;
    pending.current = true;
    queueMicrotask(() => {
      if (request === sequence.current) {
        setLoading(true);
        setError("");
        setLoadingMore(false);
      }
    });
    loadLibrary({
      type,
      query,
      sort,
      cursor: 0,
      pageSize: LIBRARY_CONFIG.initialPostCount,
    })
      .then((result) => {
        if (request !== sequence.current) return;
        setFeed(result);
        setSummary(result.summary);
      })
      .catch(() => {
        if (request === sequence.current)
          setError("We couldn't load your library. Please try again.");
      })
      .finally(() => {
        if (request === sequence.current) {
          pending.current = false;
          setLoading(false);
        }
      });
    return () => {
      sequence.current += 1;
      pending.current = false;
    };
  }, [type, query, sort, retry]);

  const loadMore = useCallback(async () => {
    if (pending.current || !feed.hasMore || loading || error) return;
    pending.current = true;
    setLoadingMore(true);
    const request = sequence.current;
    try {
      const result = await loadLibrary({
        type,
        query,
        sort,
        cursor: feed.nextCursor,
        pageSize: LIBRARY_CONFIG.postsPerLoad,
      });
      if (request !== sequence.current) return;
      setFeed((previous) => {
        const seen = new Set(previous.posts.map((post) => post.id));
        return {
          ...result,
          posts: [
            ...previous.posts,
            ...result.posts.filter((post) => !seen.has(post.id)),
          ],
        };
      });
    } catch {
      if (request === sequence.current)
        setError("We couldn't load more posts. Please try again.");
    } finally {
      if (request === sequence.current) {
        pending.current = false;
        setLoadingMore(false);
      }
    }
  }, [type, query, sort, feed.hasMore, feed.nextCursor, loading, error]);

  useEffect(() => {
    if (!sentinel.current || !feed.hasMore || loading || loadingMore || error)
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) loadMore();
      },
      { rootMargin: `${LIBRARY_CONFIG.scrollThreshold}px` },
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [feed.hasMore, loading, loadingMore, error, loadMore]);

  function clearFilters() {
    setQuery("");
    setType("all");
    setSort("recent");
  }

  return (
    <main className="wrap library-page">
      <header className="library-header">
        <div>
          <span className="eyebrow">YOUR PERSONAL COLLECTION</span>
          <h1>My Library</h1>
          <p>Everything you&apos;ve unlocked, all in one place.</p>
          <p className="library-sample">
            Sample collection · These are not your actual purchases.
          </p>
        </div>
        <Link className="button outline small library-studio-link" href="/studio">
          Creator Studio <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </header>
      {summary && (
        <section
          className="library-stats"
          aria-label="Sample library statistics"
        >
          {[
            [Library, "Purchased posts", summary.purchasedPosts],
            [LockKeyholeOpen, "Unlocked sections", summary.unlockedUnits],
            [
              Wallet,
              "Total spent",
              currency.format(summary.totalPaidPaise / 100),
            ],
          ].map(([Icon, label, value]) => (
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
      {!summary && loading && (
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
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery("")}
            >
              <X size={17} aria-hidden="true" />
            </button>
          )}
        </div>
        <label className="explore-sort">
          <span>Sort by</span>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value)}
          >
            <option value="recent">Recently unlocked</option>
            <option value="oldest">Oldest unlocked</option>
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
              onClick={() => setType(item.id)}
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
        aria-label="Purchased content"
        aria-busy={loading || loadingMore}
      >
        <div className="sr-only" role="status" aria-live="polite">
          {loading || loadingMore
            ? "Loading sample collection"
            : `${feed.posts.length} sample posts shown`}
        </div>
        {loading ? (
          <Skeleton />
        ) : (
          <>
            {feed.posts.length > 0 && (
              <div className="library-grid">
                {feed.posts.map((post) => (
                  <LibraryContentCard key={post.id} post={post} />
                ))}
              </div>
            )}
            {!error && summary?.purchasedPosts === 0 && (
              <div className="library-empty">
                <span className="library-empty-icon">
                  <BookOpen size={26} aria-hidden="true" />
                </span>
                <h2>Your collection starts here.</h2>
                <p>
                  Unlock something worth keeping. Your purchased content will
                  appear here, ready whenever you need it.
                </p>
                <Link href="/explore" className="button dark">
                  Explore content
                </Link>
              </div>
            )}
            {!error &&
              summary?.purchasedPosts > 0 &&
              feed.posts.length === 0 && (
                <div className="library-empty">
                  <h2>Nothing found.</h2>
                  <p>Try a different search or content filter.</p>
                  <button className="button outline" onClick={clearFilters}>
                    Clear filters
                  </button>
                </div>
              )}
            {loadingMore && <Skeleton />}
            {error && (
              <div className="library-error" role="alert">
                {error}{" "}
                <button onClick={() => setRetry((value) => value + 1)}>
                  Try again
                </button>
              </div>
            )}
            {feed.hasMore && !error && (
              <div ref={sentinel} className="library-sentinel" />
            )}
            {!error && !feed.hasMore && feed.posts.length > 0 && (
              <p className="library-end">You&apos;re all caught up.</p>
            )}
          </>
        )}
      </section>
    </main>
  );
}
