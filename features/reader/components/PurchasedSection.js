"use client";
import DismissibleAlert from "@/components/ui/DismissibleAlert";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { getCurrentUser } from "@/lib/api/auth";
import { getAuthorizedSection } from "../services/content.service";

function Section({ sectionId, contentId, kind, userId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let url;
    async function load() {
      try {
        const session = await getCurrentUser({ signal: controller.signal });
        if (session.user.id !== userId) throw new Error("Session changed.");
        const result = await getAuthorizedSection({
          sectionId,
          contentId,
          kind,
          context: session.context,
          signal: controller.signal,
        });
        const current = await getCurrentUser({ signal: controller.signal });
        if (
          current.user.id !== userId ||
          current.context !== session.context ||
          result.status !== "purchased"
        )
          throw new Error("Access unavailable.");
        if (controller.signal.aborted) return;
        if (result.blob) url = URL.createObjectURL(result.blob);
        setData({ ...result, blob: undefined, url });
      } catch {
        if (!controller.signal.aborted)
          setError(
            "This purchased section could not be opened. Check your session and try again.",
          );
      }
    }
    load();
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [sectionId, contentId, kind, userId, retry]);
  return (
    <main className="wrap reader-page">
      <Link href="/library">← Back to My Library</Link>
      <h1>Purchased section</h1>
      <p>
        Only your independently purchased section is shown. The original
        publication may no longer be public.
      </p>
      {error ? (
        <DismissibleAlert key={error}>
          {error}{" "}
          <button
            onClick={() => {
              setError("");
              setRetry((value) => value + 1);
            }}
          >
            Retry
          </button>
        </DismissibleAlert>
      ) : !data ? (
        <p role="status">Checking your access...</p>
      ) : data.url ? (
        // Protected bytes stay in an object URL and must not enter a shared image cache.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className="reader-crop"
          src={data.url}
          alt="Your purchased image region"
        />
      ) : (
        <div className="reader-article">
          {data.parts.map((part) => (
            <p key={part.block_id}>
              {part.runs.map((run, index) => {
                let value = run.text;
                if (run.marks.includes("bold"))
                  value = <strong>{value}</strong>;
                if (run.marks.includes("italic")) value = <em>{value}</em>;
                if (run.marks.includes("underline")) value = <u>{value}</u>;
                if (run.marks.includes("code")) value = <code>{value}</code>;
                return <span key={index}>{value}</span>;
              })}
            </p>
          ))}
        </div>
      )}
    </main>
  );
}
export default function PurchasedSection(props) {
  const { status, user, authContext } = useAuth();
  if (status === "loading")
    return (
      <main className="wrap reader-page" role="status">
        Restoring session...
      </main>
    );
  if (status !== "authenticated" || !user?.id)
    return (
      <main className="wrap reader-page">
        <p>Sign in to view a purchased section.</p>
        <Link href="/login">Log in</Link>
      </main>
    );
  return (
    <Section
      key={`${user.id}:${authContext}:${props.sectionId}`}
      {...props}
      userId={user.id}
    />
  );
}
