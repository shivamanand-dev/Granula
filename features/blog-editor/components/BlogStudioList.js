"use client";
import DismissibleAlert from "@/components/ui/DismissibleAlert";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { getCurrentUser } from "@/lib/api/auth";
import { listOwnedBlogs } from "../services/blog.service";

function BlogList({ userId, publicationStatus }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const session = await getCurrentUser({ signal: controller.signal });
        if (session.user.id !== userId) throw new Error();
        const result = await listOwnedBlogs({
          context: session.context,
          page,
          status: publicationStatus,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setData(result);
          setError("");
        }
      } catch {
        if (!controller.signal.aborted)
          setError("Your blogs could not be loaded.");
      }
    }
    load();
    return () => controller.abort();
  }, [userId, page, retry, publicationStatus]);
  return (
    <section className="studio-blogs">
      <div className="studio-blogs-heading">
        <div>
          <span className="eyebrow">YOUR WRITING</span>
          <h2>Blogs</h2>
        </div>
        <Link href="/create/blog?from=studio" className="button outline small">
          Write a blog
        </Link>
      </div>
      {error ? (
        <DismissibleAlert key={error}>
          {error}{" "}
          <button onClick={() => setRetry((value) => value + 1)}>
            Try again
          </button>
        </DismissibleAlert>
      ) : !data ? (
        <p role="status">Loading blogs...</p>
      ) : !data.results.length ? (
        <p>{publicationStatus === "all" ? "No blogs yet." : `No ${publicationStatus} blogs yet.`}</p>
      ) : (
        <>
          <div className="studio-blogs-list">
            {data.results
              .filter(
                (item) => item.type === "blog" && item.creator?.id === userId,
              )
              .map((item) => (
                <article key={item.id}>
                  <div>
                    <strong>{item.title}</strong>
                    <span>{item.status}</span>
                  </div>
                  <Link href={`/studio/blog/${item.id}`}>Open blog</Link>
                  {item.status === "published" && (
                    <Link href={`/content/${item.id}`} prefetch={false}>
                      View publication
                    </Link>
                  )}
                </article>
              ))}
          </div>
          <div className="image-studio-pagination">
            <button
              disabled={!data.previous_page}
              onClick={() => {
                setData(null);
                setPage(data.previous_page);
              }}
            >
              Previous
            </button>
            <span>Page {data.page}</span>
            <button
              disabled={!data.next_page}
              onClick={() => {
                setData(null);
                setPage(data.next_page);
              }}
            >
              Next
            </button>
          </div>
        </>
      )}
    </section>
  );
}
export default function BlogStudioList({ publicationStatus = "all" }) {
  const { status, user, authContext } = useAuth();
  if (status !== "authenticated" || !user?.id) return null;
  return <BlogList key={`${user.id}:${authContext}:${publicationStatus}`} userId={user.id} publicationStatus={publicationStatus} />;
}
