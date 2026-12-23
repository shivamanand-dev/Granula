import "server-only";
import { EXPLORE_POSTS } from "@/features/explore/data/explore.data";
import { MOCK_PURCHASES } from "../data/library.mock";
import {
  aggregatePurchases,
  filterLibrary,
  paginateLibrary,
  summarizeLibrary,
} from "../utils/libraryAggregation";

function collection() {
  return aggregatePurchases(EXPLORE_POSTS, MOCK_PURCHASES);
}
export function getLibrarySummary() {
  return summarizeLibrary(collection());
}
export function getLibraryPost(id) {
  return collection().find((post) => post.id === id) || null;
}
export function getLibraryPosts({ cursor = 0, pageSize = 9, ...filters } = {}) {
  return paginateLibrary(
    filterLibrary(collection(), filters),
    cursor,
    pageSize,
  );
}
