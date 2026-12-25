"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { getCurrentUser } from "@/lib/api/auth";
import { listOwnedImages } from "../services/image.service";
import StudioImageCard from "./StudioImageCard";
import { groupStudioCards } from "../utils/studioLayout";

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

export default function ImageStudio() {
  const { user, status } = useAuth();
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const columns = useSyncExternalStore(
    subscribeToLayout,
    columnCount,
    serverColumnCount,
  );
  useEffect(() => {
    if (status === "guest") router.replace("/login");
  }, [status, router]);
  useEffect(() => {
    if (status !== "authenticated" || !user) return;
    const abort = new AbortController();
    async function load() {
      try {
        const session = await getCurrentUser({ signal: abort.signal });
        if (session.user.id !== user.id)
          throw new Error("Your account changed.");
        const result = await listOwnedImages({
          context: session.context,
          page,
          signal: abort.signal,
        });
        if (!abort.signal.aborted) {
          setData({ ...result, ownerId: user.id, context: session.context });
          setError("");
        }
      } catch (problem) {
        if (!abort.signal.aborted) {
          setData(null);
          setError(problem.message || "Unable to load images.");
        }
      }
    }
    load();
    return () => abort.abort();
  }, [user, status, page, retry]);
  return (
    <main className="wrap image-studio">
      <div className="image-studio-heading">
        <div>
          <span className="eyebrow">YOUR CREATIVE WORK</span>
          <h1>Image studio</h1>
          <p>Return to your image drafts and published work.</p>
        </div>
        <Link className="button dark" href="/studio/image/new">
          Create an image
        </Link>
      </div>
      {status !== "authenticated" ||
      !user ||
      (data && data.ownerId !== user.id) ? (
        <p role="status">Loading images...</p>
      ) : error ? (
        <p role="alert">
          {error}{" "}
          <button onClick={() => setRetry((value) => value + 1)}>
            Try again
          </button>
        </p>
      ) : !data ? (
        <p role="status">Loading images...</p>
      ) : !data.results.length ? (
        <p>No images yet.</p>
      ) : (
        <div className="image-studio-list">
          {groupStudioCards(data.results, columns).map((items, index) => (
            <div className="image-studio-column" key={index}>
              {items.map((item) => (
                <StudioImageCard
                  key={item.id}
                  item={item}
                  context={data.context}
                />
              ))}
            </div>
          ))}
        </div>
      )}
      {status === "authenticated" && user && data?.ownerId === user.id && (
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
      )}
    </main>
  );
}
