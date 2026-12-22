import "server-only";
import { EXPLORE_POSTS } from "../data/explore.data";
import { EXPLORE_CONFIG } from "../config/explore.config";
import { filterPosts } from "../utils/filterPosts";

export function getExploreFeed({
  authenticated = false,
  cursor = 0,
  pageSize = EXPLORE_CONFIG.initialPostCount,
  ...filters
} = {}) {
  const allowed = authenticated
    ? EXPLORE_POSTS
    : EXPLORE_POSTS.slice(0, EXPLORE_CONFIG.guestPostLimit);
  const posts = filterPosts(allowed, filters);
  const offset = Math.max(0, Number(cursor) || 0);
  const end = Math.min(
    offset + Math.max(1, Math.min(pageSize, 30)),
    posts.length,
  );
  return {
    posts: posts.slice(offset, end),
    nextCursor: end < posts.length ? end : null,
    hasMore: end < posts.length,
  };
}
