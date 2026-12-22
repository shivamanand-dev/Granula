"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  X,
  LayoutGrid,
  FileText,
  Image as ImageIcon,
  Video,
  Headphones,
  ChevronDown,
} from "lucide-react";
import {
  EXPLORE_CONFIG,
  CONTENT_TYPES,
  TOPICS,
} from "../config/explore.config";
import { loadExplorePage } from "../services/explore.actions";
import { PostCard, MasonryGrid, EditorialGrid } from "./PostCard";
import GuestFeedOverlay from "./GuestFeedOverlay";
import { BRAND } from "@/config/brand.config";
import { filterPosts } from "../utils/filterPosts";
import useSlidingIndicator from "../hooks/useSlidingIndicator";

const icons = {
  all: LayoutGrid,
  blog: FileText,
  image: ImageIcon,
  video: Video,
  audio: Headphones,
};
const defaults = { type: "all", category: "all", query: "", sort: "latest" };
const sorts = ["latest", "price-asc", "price-desc"];

function readFilters() {
  const params = new URLSearchParams(window.location.search);
  const type = params.get("type");
  const category = params.get("category");
  const sort = params.get("sort");
  return {
    type: ["all", "blog", "image"].includes(type) ? type : "all",
    category:
      TOPICS.find((item) => item.toLowerCase() === category?.toLowerCase()) ||
      "all",
    query: (params.get("q") || "").slice(0, 150),
    sort: sorts.includes(sort) ? sort : "latest",
  };
}
function toParams(filters) {
  const params = new URLSearchParams();
  if (filters.type !== "all") params.set("type", filters.type);
  if (filters.category !== "all")
    params.set("category", filters.category.toLowerCase());
  if (filters.query.trim()) params.set("q", filters.query.trim());
  if (filters.sort !== "latest") params.set("sort", filters.sort);
  return params.toString();
}
function Skeleton({ type }) {
  const Grid = type === "blog" ? EditorialGrid : MasonryGrid;
  return (
    <div className="feed-skeleton" aria-hidden="true">
      <Grid imageOnly={type === "image"}>
        {[0, 1, 2].map((i) => (
          <div className="skeleton-card" key={i}>
            <div />
            <span />
            <span />
          </div>
        ))}
      </Grid>
    </div>
  );
}

export default function ExplorePage({ initial, authenticated }) {
  const [filters, setFilters] = useState(defaults);
  const [query, setQuery] = useState("");
  const [ready, setReady] = useState(false);
  const [feed, setFeed] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [errorPhase, setErrorPhase] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const sentinel = useRef(null);
  const request = useRef(0);
  const loadingRef = useRef(false);
  const initialRequest = useRef(true);
  const { containerRef: typeContainerRef, indicatorRef: typeIndicatorRef } =
    useSlidingIndicator(filters.type);
  const {
    containerRef: topicContainerRef,
    indicatorRef: topicIndicatorRef,
    labelsRef: topicLabelsRef,
  } = useSlidingIndicator(filters.category, true);

  useEffect(() => {
    function sync() {
      const next = readFilters();
      setFilters(next);
      setQuery(next.query);
    }
    let mounted = true;
    queueMicrotask(() => {
      if (mounted) {
        sync();
        setReady(true);
      }
    });
    window.addEventListener("popstate", sync);
    return () => {
      mounted = false;
      window.removeEventListener("popstate", sync);
    };
  }, []);
  useEffect(() => {
    const timeout = window.setTimeout(
      () =>
        setFilters((current) =>
          current.query === query ? current : { ...current, query },
        ),
      250,
    );
    return () => window.clearTimeout(timeout);
  }, [query]);
  const serialized = toParams(filters);
  useEffect(() => {
    if (ready)
      window.history.replaceState(
        null,
        "",
        `/explore${serialized ? `?${serialized}` : ""}`,
      );
  }, [ready, serialized]);

  useEffect(() => {
    if (!authenticated || !ready) return;
    if (initialRequest.current && serialized === "" && retryKey === 0) {
      initialRequest.current = false;
      return;
    }
    initialRequest.current = false;
    const id = ++request.current;
    loadingRef.current = true;
    setLoading(true);
    setError("");
    setErrorPhase("");
    loadExplorePage({
      ...filters,
      cursor: 0,
      pageSize: EXPLORE_CONFIG.initialPostCount,
    })
      .then((result) => {
        if (id === request.current) setFeed(result);
      })
      .catch(() => {
        if (id === request.current) {
          setError("We couldn't load posts. Please try again.");
          setErrorPhase("initial");
        }
      })
      .finally(() => {
        if (id === request.current) {
          loadingRef.current = false;
          setLoading(false);
        }
      });
    return () => {
      request.current += 1;
      loadingRef.current = false;
    };
  }, [authenticated, ready, serialized, retryKey, filters]);

  const loadMore = useCallback(
    async (retry = false) => {
      if (
        !authenticated ||
        !feed.hasMore ||
        loadingRef.current ||
        (error && !retry)
      )
        return;
      loadingRef.current = true;
      setLoading(true);
      setError("");
      setErrorPhase("");
      const id = request.current;
      try {
        const result = await loadExplorePage({
          ...filters,
          cursor: feed.nextCursor,
          pageSize: EXPLORE_CONFIG.postsPerLoad,
        });
        if (id !== request.current) return;
        setFeed((previous) => {
          const existing = new Set(previous.posts.map((p) => p.id));
          return {
            ...result,
            posts: [
              ...previous.posts,
              ...result.posts.filter((p) => !existing.has(p.id)),
            ],
          };
        });
      } catch {
        if (id === request.current) {
          setError("We couldn't load more posts. Please try again.");
          setErrorPhase("more");
        }
      } finally {
        if (id === request.current) {
          loadingRef.current = false;
          setLoading(false);
        }
      }
    },
    [authenticated, feed.hasMore, feed.nextCursor, filters, error],
  );
  useEffect(() => {
    if (
      !authenticated ||
      !feed.hasMore ||
      !sentinel.current ||
      loading ||
      error
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) loadMore();
      },
      { rootMargin: `${EXPLORE_CONFIG.scrollThreshold}px` },
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [authenticated, feed.hasMore, loading, error, loadMore]);

  const posts = useMemo(
    () => (authenticated ? feed.posts : filterPosts(initial.posts, filters)),
    [authenticated, feed.posts, initial.posts, filters],
  );
  const Grid = filters.type === "blog" ? EditorialGrid : MasonryGrid;
  const returnTo = `/explore${serialized ? `?${serialized}` : ""}`;
  function reset() {
    setQuery("");
    setFilters(defaults);
  }
  return (
    <main className="explore-page wrap">
      <header className="explore-header">
        <div>
          <span className="eyebrow">A LITTLE MORE TO DISCOVER</span>
          <h1>
            Explore <em>creativity.</em>
          </h1>
          <p>Discover stories, ideas and perspectives worth unlocking.</p>
        </div>
        <span className="explore-header-note">
          THE {BRAND.name.toUpperCase()} EDIT &nbsp; / &nbsp; SAMPLE CONTENT
        </span>
      </header>
      <div className="explore-search">
        <Search size={19} aria-hidden="true" />
        <label className="sr-only" htmlFor="explore-search">
          Search posts, creators and topics
        </label>
        <input
          id="explore-search"
          type="search"
          placeholder="Search posts, creators and topics..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {query && (
          <button aria-label="Clear search" onClick={() => setQuery("")}>
            <X size={17} aria-hidden="true" />
          </button>
        )}
      </div>
      <nav
        className="explore-types"
        aria-label="Content type"
        ref={typeContainerRef}
      >
        {CONTENT_TYPES.map((item) => {
          const Icon = icons[item.id];
          return (
            <button
              key={item.id}
              type="button"
              disabled={item.disabled}
              aria-pressed={
                !item.disabled ? filters.type === item.id : undefined
              }
              title={item.disabled ? "Coming soon" : undefined}
              onClick={() =>
                setFilters((current) => ({ ...current, type: item.id }))
              }
            >
              <Icon size={16} aria-hidden="true" />
              {item.label}
              {item.disabled && <span className="coming-soon">Soon</span>}
            </button>
          );
        })}
        <span
          className="explore-type-indicator"
          ref={typeIndicatorRef}
          aria-hidden="true"
        />
      </nav>
      <div
        className="explore-topics"
        role="group"
        aria-label="Filter by topic"
        ref={topicContainerRef}
      >
        {["all", ...TOPICS].map((category) => (
          <button
            key={category}
            aria-pressed={filters.category === category}
            onClick={() => setFilters((current) => ({ ...current, category }))}
          >
            {category === "all" ? "All topics" : category}
          </button>
        ))}
        <span
          className="explore-topic-indicator"
          ref={topicIndicatorRef}
          aria-hidden="true"
        />
        <div
          className="explore-topic-labels"
          ref={topicLabelsRef}
          aria-hidden="true"
        >
          {["all", ...TOPICS].map((category) => (
            <span className="topic-label-copy" key={category}>
              {category === "all" ? "All topics" : category}
            </span>
          ))}
        </div>
      </div>
      <div className="explore-feed-heading">
        <div>
          <span className="eyebrow">CURATED FOR THE CURIOUS</span>
          <h2>
            {filters.type === "blog"
              ? "Stories to stay with."
              : filters.type === "image"
                ? "A different perspective."
                : "A little bit of everything."}
          </h2>
        </div>
        <label className="explore-sort">
          <span>Sort by</span>
          <select
            value={filters.sort}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                sort: event.target.value,
              }))
            }
          >
            <option value="latest">Latest</option>
            <option value="price-asc">Price: Low to high</option>
            <option value="price-desc">Price: High to low</option>
          </select>
          <ChevronDown size={14} aria-hidden="true" />
        </label>
      </div>
      <div className="explore-feed" aria-busy={loading}>
        <div className="sr-only" role="status" aria-live="polite">
          {loading ? "Loading posts" : `${posts.length} posts shown`}
        </div>
        {posts.length > 0 && (
          <Grid imageOnly={filters.type === "image"}>
            {posts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </Grid>
        )}
        {!loading && !error && posts.length === 0 && (
          <div className="explore-empty">
            <h3>No posts found.</h3>
            <p>Try a different search or explore another topic.</p>
            <button className="button outline" onClick={reset}>
              Clear filters
            </button>
          </div>
        )}
        {loading && <Skeleton type={filters.type} />}
        {error && (
          <div className="explore-error" role="alert">
            {error}{" "}
            <button
              onClick={() => {
                if (errorPhase === "more") {
                  loadMore(true);
                } else {
                  setError("");
                  setRetryKey((key) => key + 1);
                }
              }}
            >
              Try again
            </button>
          </div>
        )}
        {authenticated ? (
          <>
            {feed.hasMore && <div className="feed-sentinel" ref={sentinel} />}
            {!loading && !error && !feed.hasMore && posts.length > 0 && (
              <p className="explore-end">You&apos;re all caught up.</p>
            )}
          </>
        ) : (
          <GuestFeedOverlay type={filters.type} returnTo={returnTo} />
        )}
      </div>
    </main>
  );
}
