"use client";
import DismissibleAlert from "@/components/ui/DismissibleAlert";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Search,
  X,
  LayoutGrid,
  FileText,
  Image as ImageIcon,
  Video,
  Headphones,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import {
  EXPLORE_CONFIG,
  CONTENT_TYPES,
  TOPICS,
} from "../config/explore.config";
import { listPublished, appendUniquePosts } from "../services/explore.service";
import { PostCard, MasonryGrid, EditorialGrid } from "./PostCard";
import GuestFeedOverlay from "./GuestFeedOverlay";
import { BRAND } from "@/config/brand.config";
import useSlidingIndicator from "../hooks/useSlidingIndicator";

const icons = {
  all: LayoutGrid,
  blog: FileText,
  image: ImageIcon,
  video: Video,
  audio: Headphones,
};
const defaults = { type: "all", category: "all", query: "" };
const empty = { posts: [], nextPage: null, loginRequired: false };

function readFilters() {
  const params = new URLSearchParams(window.location.search);
  const type = params.get("type");
  const category = params.get("category");
  return {
    type: ["blog", "image"].includes(type) ? type : "all",
    category:
      TOPICS.find((item) => item.toLowerCase() === category?.toLowerCase()) ||
      "all",
    query: (params.get("q") || "").slice(0, 100),
  };
}
function toParams(filters) {
  const params = new URLSearchParams();
  if (filters.type !== "all") params.set("type", filters.type);
  if (filters.category !== "all")
    params.set("category", filters.category.toLowerCase());
  if (filters.query.trim()) params.set("q", filters.query.trim());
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

export default function ExplorePage() {
  const { status, user } = useAuth();
  const [filters, setFilters] = useState(defaults);
  const [query, setQuery] = useState("");
  const [ready, setReady] = useState(false);
  const [feed, setFeed] = useState({ ...empty, key: null });
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [errorPhase, setErrorPhase] = useState("");
  const [refresh, setRefresh] = useState(0);
  const sentinel = useRef(null);
  const version = useRef(0);
  const pending = useRef(false);
  const nextAbort = useRef(null);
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
    function onFocus() {
      if (document.visibilityState === "visible")
        setRefresh((value) => value + 1);
    }
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  const identity =
    status === "authenticated" && user?.id ? `user:${user.id}` : status;
  const key = `${identity}|${serialized}|${refresh}`;
  const eligible =
    ready &&
    (status === "guest" ||
      status === "error" ||
      (status === "authenticated" && !!user?.id));
  useEffect(() => {
    if (!eligible) return;
    const id = ++version.current;
    const controller = new AbortController();
    nextAbort.current?.abort();
    pending.current = true;
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      setLoading(true);
      setLoadingMore(false);
      setError("");
      setErrorPhase("");
    });
    listPublished(
      {
        type: filters.type,
        category: filters.category.toLowerCase(),
        query: filters.query,
        page: 1,
        pageSize: EXPLORE_CONFIG.pageSize,
      },
      { signal: controller.signal },
    )
      .then((result) => {
        if (id !== version.current || controller.signal.aborted) return;
        setFeed({
          key,
          posts: appendUniquePosts([], result.results),
          nextPage: result.next_page,
          loginRequired: result.login_required_for_more,
        });
      })
      .catch((problem) => {
        if (id !== version.current || controller.signal.aborted) return;
        setFeed({ ...empty, key });
        setError(
          problem.status === 429
            ? "Too many requests. Please wait and try again."
            : "We couldn't load posts. Please try again.",
        );
        setErrorPhase("initial");
      })
      .finally(() => {
        if (id === version.current && !controller.signal.aborted) {
          pending.current = false;
          setLoading(false);
        }
      });
    return () => {
      controller.abort();
      nextAbort.current?.abort();
      version.current += 1;
      pending.current = false;
    };
  }, [eligible, key, filters.type, filters.category, filters.query]);

  const current = eligible && feed.key === key ? feed : empty;
  const initialLoading =
    !ready ||
    status === "loading" ||
    (eligible && (feed.key !== key || loading));
  const loadMore = useCallback(
    async (retry = false) => {
      if (
        !eligible ||
        feed.key !== key ||
        !current.nextPage ||
        current.loginRequired ||
        pending.current ||
        (error && !retry)
      )
        return;
      const id = version.current;
      const controller = new AbortController();
      nextAbort.current = controller;
      pending.current = true;
      setLoadingMore(true);
      setError("");
      setErrorPhase("");
      try {
        const result = await listPublished(
          {
            type: filters.type,
            category: filters.category.toLowerCase(),
            query: filters.query,
            page: current.nextPage,
            pageSize: EXPLORE_CONFIG.pageSize,
          },
          { signal: controller.signal },
        );
        if (id !== version.current || controller.signal.aborted) return;
        setFeed((previous) =>
          previous.key === key
            ? {
                ...previous,
                posts: appendUniquePosts(previous.posts, result.results),
                nextPage: result.next_page,
                loginRequired: result.login_required_for_more,
              }
            : previous,
        );
      } catch (problem) {
        if (id !== version.current || controller.signal.aborted) return;
        setError(
          problem.status === 429
            ? "Too many requests. Please wait and try again."
            : "We couldn't load more posts. Please try again.",
        );
        setErrorPhase("more");
      } finally {
        if (id === version.current && !controller.signal.aborted) {
          pending.current = false;
          setLoadingMore(false);
        }
      }
    },
    [
      eligible,
      feed.key,
      key,
      current.nextPage,
      current.loginRequired,
      error,
      filters,
    ],
  );
  useEffect(() => {
    const target = sentinel.current;
    if (
      !target ||
      !current.nextPage ||
      initialLoading ||
      loadingMore ||
      error ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      },
      { rootMargin: `${EXPLORE_CONFIG.scrollThreshold}px` },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [current.nextPage, initialLoading, loadingMore, error, loadMore]);

  const Grid = filters.type === "blog" ? EditorialGrid : MasonryGrid;
  const returnTo = `/explore${serialized ? `?${serialized}` : ""}`;
  function reset() {
    setQuery("");
    setFilters(defaults);
  }
  const emptyTitle = filters.query
    ? "No matching posts found."
    : filters.category !== "all"
      ? "No posts found for this topic."
      : filters.type === "blog"
        ? "No published blogs yet."
        : filters.type === "image"
          ? "No published images yet."
          : "No published posts yet.";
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
          THE {BRAND.name.toUpperCase()} EDIT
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
          maxLength={100}
          placeholder="Search posts, creators and topics..."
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
            type="button"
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
      </div>
      <div className="explore-feed" aria-busy={initialLoading || loadingMore}>
        <div className="sr-only" role="status" aria-live="polite">
          {initialLoading || loadingMore
            ? "Loading posts"
            : `${current.posts.length} posts shown`}
        </div>
        <>
          {!initialLoading && current.posts.length > 0 && (
            <Grid imageOnly={filters.type === "image"}>
              {current.posts.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </Grid>
          )}
          {initialLoading && <Skeleton type={filters.type} />}
          {!initialLoading && !error && current.posts.length === 0 && (
            <div className="explore-empty">
              <h3>{emptyTitle}</h3>
              <p>Try a different search or explore another topic.</p>
              <button className="button outline" onClick={reset}>
                Clear filters
              </button>
            </div>
          )}
          {loadingMore && <Skeleton type={filters.type} />}
          {error && !initialLoading && (
            <DismissibleAlert key={error}>
              {error}{" "}
              <button
                type="button"
                onClick={() =>
                  errorPhase === "more"
                    ? loadMore(true)
                    : setRefresh((value) => value + 1)
                }
              >
                Try again
              </button>
            </DismissibleAlert>
          )}
          {!initialLoading && current.nextPage && !error && (
            <div className="explore-end" ref={sentinel}>
              <button
                className="button outline"
                disabled={loadingMore}
                onClick={() => loadMore()}
              >
                Load more
              </button>
            </div>
          )}
          {!initialLoading &&
            !error &&
            !current.nextPage &&
            current.loginRequired && (
              <GuestFeedOverlay type={filters.type} returnTo={returnTo} />
            )}
          {!initialLoading &&
            !error &&
            !current.nextPage &&
            !current.loginRequired &&
            current.posts.length > 0 && (
              <p className="explore-end">You&apos;re all caught up.</p>
            )}
        </>
      </div>
    </main>
  );
}
