"use client";
import DismissibleAlert from "@/components/ui/DismissibleAlert";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImagePlus, Images } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { getCurrentUser } from "@/lib/api/auth";
import { listOwnedImages } from "../services/image.service";
import StudioImageCard from "./StudioImageCard";
import BlogStudioList from "@/features/blog-editor/components/BlogStudioList";
import {
  groupStudioCards,
  subscribeToLayout,
  columnCount,
  serverColumnCount,
} from "../utils/studioLayout";

export default function ImageStudio() {
  const { user, status } = useAuth();
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [publicationStatus, setPublicationStatus] = useState("all");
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
          status: publicationStatus,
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
  }, [user, status, page, retry, publicationStatus]);
  return (
    <main className="wrap image-studio">
      <div className="image-studio-heading">
        <div>
          <span className="eyebrow">YOUR CREATIVE WORK</span>
          <h1>Image studio</h1>
          <p>Return to your image drafts and published work.</p>
        </div>
        <Link className="button dark" href="/studio/image/new">
          <ImagePlus size={17} aria-hidden="true" /> Create an image
        </Link>
      </div>
      <div className="studio-status-filter" role="group" aria-label="Filter by publication status">
        {[ ["all", "All"], ["draft", "Draft"], ["published", "Published"], ["unpublished", "Unpublished"] ].map(([value, label]) => (
          <button key={value} type="button" aria-pressed={publicationStatus === value} onClick={() => { if (value !== publicationStatus) { setData(null); setPage(1); setPublicationStatus(value); } }}>{label}</button>
        ))}
      </div>
      {status !== "authenticated" ||
      !user ||
      (data && data.ownerId !== user.id) ? (
        <p className="image-studio-loading" role="status">
          Loading images...
        </p>
      ) : error ? (
        <DismissibleAlert key={error}>
          {error}{" "}
          <button onClick={() => setRetry((value) => value + 1)}>
            Try again
          </button>
        </DismissibleAlert>
      ) : !data ? (
        <p className="image-studio-loading" role="status">
          Loading images...
        </p>
      ) : !data.results.length ? (
        <div className="image-studio-empty">
          <span className="image-studio-empty-icon">
            <Images size={24} aria-hidden="true" />
          </span>
          <h2>{publicationStatus === "all" ? "Your images start here." : `No ${publicationStatus} images yet.`}</h2>
          <p>
            When you create an image, you can return to it here to keep working
            or manage your publication.
          </p>
        </div>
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
      <BlogStudioList publicationStatus={publicationStatus} />
    </main>
  );
}
