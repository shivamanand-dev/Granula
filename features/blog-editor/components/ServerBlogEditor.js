"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { getCurrentUser } from "@/lib/api/auth";
import { getOwnedBlog } from "../services/blog.service";
import { validateDocument, validateSectionRanges } from "../utils/blogDocument";
import BlogEditor from "./BlogEditor";
import { readBlogRecovery, clearBlogRecovery } from "../services/blogRecovery";

function OwnedBlog({ id, userId, returnTo }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const session = await getCurrentUser({ signal: controller.signal });
        if (session.user.id !== userId)
          throw new Error("Your account changed.");
        const data = await getOwnedBlog(id, {
          context: session.context,
          signal: controller.signal,
        });
        validateDocument(data.document);
        validateSectionRanges(data.document, data.sections);
        if (
          data.sections.some(
            (section) =>
              section.currency !== "INR" ||
              (section.price_minor !== null &&
                (!Number.isSafeInteger(section.price_minor) ||
                  section.price_minor <= 0)),
          )
        )
          throw new Error(
            "This blog has invalid premium section pricing. Your server draft remains unchanged.",
          );
        if (data.document.blocks.some((block) => block.kind !== "paragraph"))
          throw new Error(
            "This blog contains block types that cannot yet be safely restored in the editor. Your server draft remains unchanged.",
          );
        if (!controller.signal.aborted) {
          try {
            if (
              readBlogRecovery(window.localStorage, userId)?.contentId ===
              data.id
            )
              clearBlogRecovery(window.localStorage, userId);
          } catch {
            /* Recovery remains available if browser storage cannot be updated. */
          }
          setResult(data);
        }
      } catch (problem) {
        if (!controller.signal.aborted)
          setError(
            problem.code === "INVALID_RESPONSE" || problem.status
              ? "This blog could not be opened. Check your access and try again."
              : problem.message || "This blog could not be opened.",
          );
      }
    }
    load();
    return () => controller.abort();
  }, [id, userId, retry]);
  if (error)
    return (
      <main className="blog-integration-state" role="alert">
        <h1>Unable to open this blog</h1>
        <p>{error}</p>
        <button
          className="button outline"
          onClick={() => {
            setError("");
            setRetry((value) => value + 1);
          }}
        >
          Try again
        </button>{" "}
        <Link href={returnTo}>Back</Link>
      </main>
    );
  if (!result)
    return (
      <main className="blog-integration-state" role="status">
        Loading your blog...
      </main>
    );
  return <BlogEditor owner={result} returnTo={returnTo} />;
}
export default function ServerBlogEditor({ id, returnTo = "/studio" }) {
  const { status, user, authContext } = useAuth();
  if (status === "loading")
    return (
      <main className="blog-integration-state" role="status">
        Restoring your session...
      </main>
    );
  if (status !== "authenticated" || !user?.id)
    return (
      <main className="blog-integration-state">
        <p>Sign in to open your blog.</p>
        <Link href="/login">Log in</Link>
      </main>
    );
  return (
    <OwnedBlog
      key={`${id}:${user.id}:${authContext}`}
      id={id}
      userId={user.id}
      returnTo={returnTo}
    />
  );
}
