export function filterPosts(
  posts,
  { type = "all", category = "all", query = "", sort = "latest" } = {},
) {
  const term = query.trim().toLocaleLowerCase();
  const result = posts.filter(
    (post) =>
      (type === "all" || post.type === type) &&
      (category === "all" ||
        post.category.toLocaleLowerCase() === category.toLocaleLowerCase()) &&
      (!term ||
        [post.title, post.category, post.creator.name, post.excerpt].some(
          (value) => value.toLocaleLowerCase().includes(term),
        )),
  );
  return result.sort((a, b) =>
    sort === "price-asc"
      ? a.startingPrice - b.startingPrice ||
        b.publishedAt.localeCompare(a.publishedAt)
      : sort === "price-desc"
        ? b.startingPrice - a.startingPrice ||
          b.publishedAt.localeCompare(a.publishedAt)
        : b.publishedAt.localeCompare(a.publishedAt),
  );
}
