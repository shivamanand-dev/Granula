"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LockKeyhole, ArrowLeft } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { getCurrentUser } from "@/lib/api/auth";
import { formatPricePaise } from "@/features/blog-editor/utils/price";
import PurchaseDialog from "./PurchaseDialog";
import UnavailableState from "@/components/ui/UnavailableState";
import {
  getPublicContent,
  getPublicImage,
  pngDimensions,
  getAuthorizedSection,
  UUID,
} from "../services/content.service";

function Runs({ runs }) {
  return runs.map((run, index) => {
    let value = run.text;
    if (run.marks.includes("bold")) value = <strong>{value}</strong>;
    if (run.marks.includes("italic")) value = <em>{value}</em>;
    if (run.marks.includes("underline")) value = <u>{value}</u>;
    if (run.marks.includes("code")) value = <code>{value}</code>;
    return <span key={index}>{value}</span>;
  });
}

function accessActionLabel(state) {
  if (state === "loading") return "Checking access…";
  if (state === "locked") return "Unlock";
  if (state === "login") return "Sign in";
  if (state === "error") return "Retry access";
  return "Check access";
}

function ReaderBody({ contentId, status, userId, authContext }) {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState("");
  const [previewRetry, setPreviewRetry] = useState(0);
  const [sections, setSections] = useState({});
  const [intent, setIntent] = useState(null);
  const [purchase, setPurchase] = useState(null);
  const requests = useRef(new Map());
  const urls = useRef(new Set());
  const alive = useRef(true);
  const intentHandled = useRef(false);
  useEffect(() => {
    alive.current = true;
    const currentRequests = requests.current;
    const currentUrls = urls.current;
    const controller = new AbortController();
    const requested = new URLSearchParams(window.location.search).get(
      "section",
    );
    queueMicrotask(() => {
      if (!controller.signal.aborted && UUID.test(requested || ""))
        setIntent(requested);
    });
    getPublicContent(contentId, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setDetail(data);
      })
      .catch((problem) => {
        if (!controller.signal.aborted)
          setError(
            problem.status === 404 || !UUID.test(contentId)
              ? "missing"
              : "error",
          );
      });
    return () => {
      alive.current = false;
      controller.abort();
      currentRequests.forEach((request) => request.abort());
      currentRequests.clear();
      currentUrls.forEach((url) => URL.revokeObjectURL(url));
      currentUrls.clear();
    };
  }, [contentId, retry]);
  useEffect(() => {
    if (!detail || detail.type !== "image") return;
    const controller = new AbortController();
    let url;
    getPublicImage(contentId, { signal: controller.signal })
      .then(async (blob) => {
        const size = await pngDimensions(blob);
        if (
          size.width !== detail.image.width ||
          size.height !== detail.image.height
        )
          throw new Error("Invalid image dimensions.");
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setPreview(url);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setPreviewError("The safe image preview is unavailable.");
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [contentId, detail, previewRetry]);

  const openSection = useCallback(
    async (section) => {
      if (status !== "authenticated" || !userId) {
        setSections((current) => ({
          ...current,
          [section.id]: { state: "login" },
        }));
        return;
      }
      if (requests.current.has(section.id)) return;
      const controller = new AbortController();
      requests.current.set(section.id, controller);
      setSections((current) => ({
        ...current,
        [section.id]: { state: "loading" },
      }));
      try {
        const session = await getCurrentUser({ signal: controller.signal });
        if (session.user.id !== userId)
          throw new Error("Your session changed.");
        const result = await getAuthorizedSection({
          contentId,
          sectionId: section.id,
          kind: section.kind,
          rect: section.rect,
          context: session.context,
          signal: controller.signal,
        });
        const current = await getCurrentUser({ signal: controller.signal });
        if (current.user.id !== userId || current.context !== session.context)
          throw new Error("Your session changed.");
        if (controller.signal.aborted || !alive.current) return;
        if (result.status === "locked")
          setSections((previous) => ({
            ...previous,
            [section.id]: { state: "locked" },
          }));
        else if (result.blob) {
          const url = URL.createObjectURL(result.blob);
          urls.current.add(url);
          setSections((previous) => ({
            ...previous,
            [section.id]: { state: "revealed", url },
          }));
        } else
          setSections((previous) => ({
            ...previous,
            [section.id]: { state: "revealed", parts: result.parts },
          }));
      } catch (problem) {
        if (!controller.signal.aborted && alive.current)
          setSections((previous) => ({
            ...previous,
            [section.id]: { state: problem.status === 401 ? "login" : "error" },
          }));
      } finally {
        requests.current.delete(section.id);
      }
    },
    [contentId, status, userId],
  );
  useEffect(() => {
    if (
      !intent ||
      !detail ||
      status !== "authenticated" ||
      intentHandled.current
    )
      return;
    const section = detail.sections.find((item) => item.id === intent);
    if (section) {
      intentHandled.current = true;
      queueMicrotask(() => {
        if (alive.current) openSection(section);
      });
    }
  }, [intent, detail, status, openSection]);

  function SectionAction({ section, index }) {
    const state = sections[section.id]?.state;
    const label =
      detail.type === "image" ? `Region ${index + 1}` : `Section ${index + 1}`;
    const destination = encodeURIComponent(
      `/content/${contentId}?section=${section.id}`,
    );
    return (
      <div className="reader-section-action" id={`section-${section.id}`}>
        <strong>
          {label} · {formatPricePaise(section.price_minor)}
        </strong>
        {state === "revealed" ? (
          <span>Unlocked</span>
        ) : state === "login" ? (
          <span>
            <Link href={`/login?returnTo=${destination}`}>Log in</Link> or{" "}
            <Link href={`/signup?returnTo=${destination}`}>sign up</Link> to
            continue.
          </span>
        ) : state === "locked" ? (
          <button
            type="button"
            className="button outline small"
            onClick={() => setPurchase({ section, label })}
          >
            Unlock
          </button>
        ) : (
          <button
            type="button"
            className="button outline small"
            disabled={state === "loading"}
            onClick={() => openSection(section)}
          >
            {accessActionLabel(state)}
          </button>
        )}
      </div>
    );
  }
  if (error)
    return (
      <main className="wrap reader-page">
        <UnavailableState
          missing={error === "missing"}
          onRetry={
            error === "missing"
              ? undefined
              : () => {
                  setError("");
                  setDetail(null);
                  setRetry((value) => value + 1);
                }
          }
        />
      </main>
    );
  if (!detail)
    return (
      <main className="wrap reader-page" role="status">
        Loading content...
      </main>
    );
  const firstLockedFragment = new Map();
  if (detail.type === "blog") {
    for (const block of detail.blocks)
      block.fragments.forEach((fragment, index) => {
        if (
          fragment.kind === "locked" &&
          !firstLockedFragment.has(fragment.section_id)
        )
          firstLockedFragment.set(fragment.section_id, `${block.id}:${index}`);
      });
  }
  return (
    <main className="wrap reader-page">
      <Link href="/explore" className="reader-back">
        <ArrowLeft size={16} /> Back to Explore
      </Link>
      <article className={detail.type === "blog" ? "reader-blog" : undefined}>
        {purchase && (
          <PurchaseDialog
            title={detail.title}
            creator={detail.creator.display_name}
            type={detail.type}
            contentId={contentId}
            userId={userId}
            context={authContext}
            section={purchase.section}
            label={purchase.label}
            onClose={() => setPurchase(null)}
            onUnlock={() => openSection(purchase.section)}
            onPriceChange={async () => {
              try {
                const latest = await getPublicContent(contentId);
                if (!alive.current) return;
                const updated = latest.sections.find((item) => item.id === purchase.section.id);
                if (!updated) { setPurchase(null); setDetail(latest); return; }
                setDetail(latest); setPurchase({ ...purchase, section: updated });
              } catch { if (alive.current) { setPurchase(null); setError("error"); } }
            }}
          />
        )}
        <header className="reader-header">
          <span className="eyebrow">
            {detail.type === "blog" ? "STORY" : "IMAGE"}
            {detail.category ? ` / ${detail.category}` : ""}
          </span>
          <h1>{detail.title}</h1>
          {detail.description && <p>{detail.description}</p>}
          <p>
            By {detail.creator.display_name} ·{" "}
            <time dateTime={detail.published_at}>
              {Number.isFinite(Date.parse(detail.published_at))
                ? new Intl.DateTimeFormat("en-IN", {
                    dateStyle: "medium",
                    timeZone: "UTC",
                  }).format(new Date(detail.published_at))
                : ""}
            </time>
          </p>
        </header>
        {detail.type === "image" ? (
          <>
            {preview ? (
              <div
                className="reader-image-frame"
                style={{
                  aspectRatio: `${detail.image.width} / ${detail.image.height}`,
                  maxWidth: `${(detail.image.width / detail.image.height) * 72}dvh`,
                }}
              >
                {/* The base image is always the server-masked public PNG. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={preview} alt={detail.title} />
                {detail.sections.map((section, index) => {
                  const rect = section.rect;
                  const state = sections[section.id];
                  const regionStatus = accessActionLabel(state?.state);
                  const style = {
                    left: `${(rect.x / detail.image.width) * 100}%`,
                    top: `${(rect.y / detail.image.height) * 100}%`,
                    width: `${(rect.width / detail.image.width) * 100}%`,
                    height: `${(rect.height / detail.image.height) * 100}%`,
                  };
                  return state?.state === "revealed" ? (
                    <div
                      key={section.id}
                      className="reader-region"
                      style={style}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={state.url}
                        alt={`Unlocked region ${index + 1}`}
                      />
                    </div>
                  ) : (
                    <button
                      key={section.id}
                      type="button"
                      className="reader-region reader-mask"
                      style={style}
                      aria-label={`Region ${index + 1}, ${formatPricePaise(section.price_minor)}, ${regionStatus}`}
                      aria-busy={state?.state === "loading"}
                      disabled={state?.state === "loading"}
                      onClick={() => {
                        if (state?.state === "login")
                          document
                            .getElementById(`section-${section.id}`)
                            ?.scrollIntoView({
                              behavior: window.matchMedia(
                                "(prefers-reduced-motion: reduce)",
                              ).matches
                                ? "auto"
                                : "smooth",
                              block: "center",
                            });
                        else if (state?.state === "locked")
                          setPurchase({
                            section,
                            label: `Region ${index + 1}`,
                          });
                        else openSection(section);
                      }}
                    >
                      <span className="reader-mask-badge" aria-hidden="true">
                        <LockKeyhole size={16} />
                        <span className="reader-mask-caption">
                          <strong>
                            {formatPricePaise(section.price_minor)}
                          </strong>
                          <span>{regionStatus}</span>
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p role={previewError ? "alert" : "status"}>
                {previewError || "Loading safe preview..."}
                {previewError && (
                  <>
                    {" "}
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewError("");
                        setPreviewRetry((value) => value + 1);
                      }}
                    >
                      Retry preview
                    </button>
                  </>
                )}
              </p>
            )}
          </>
        ) : (
          <div className="reader-article">
            {detail.blocks.map((block) => {
              const Tag = {
                paragraph: "p",
                heading_1: "h2",
                heading_2: "h3",
                quote: "blockquote",
                bullet_item: "p",
                ordered_item: "p",
              }[block.kind];
              return (
                <Tag key={block.id}>
                  {block.fragments.map((fragment, index) => {
                    if (fragment.kind === "free")
                      return <Runs key={index} runs={fragment.runs} />;
                    const section = detail.sections.find(
                      (item) => item.id === fragment.section_id,
                    );
                    const part = sections[section.id]?.parts?.find(
                      (item) => item.block_id === block.id,
                    );
                    return part ? (
                      <Runs key={index} runs={part.runs} />
                    ) : firstLockedFragment.get(fragment.section_id) !==
                      `${block.id}:${index}` ? (
                      <span key={index} className="reader-text-lock">
                        Locked section continued
                      </span>
                    ) : (
                      <button
                        key={index}
                        type="button"
                        className="reader-text-lock"
                        aria-busy={sections[section.id]?.state === "loading"}
                        disabled={sections[section.id]?.state === "loading"}
                        onClick={() => {
                          if (sections[section.id]?.state === "locked")
                            setPurchase({ section, label: `Section ${detail.sections.indexOf(section) + 1}` });
                          else if (sections[section.id]?.state === "login")
                            document.getElementById(`section-${section.id}`)?.scrollIntoView({ block: "center" });
                          else openSection(section);
                        }}
                      >
                        <LockKeyhole size={13} /> {accessActionLabel(sections[section.id]?.state)} ·{" "}
                        {formatPricePaise(section.price_minor)}
                      </button>
                    );
                  })}
                </Tag>
              );
            })}
          </div>
        )}
        {detail.sections.length > 0 && (
          <section className="reader-sections" aria-label="Premium sections">
            <h2>
              Individually locked{" "}
              {detail.type === "image" ? "regions" : "sections"}
            </h2>
            <p>Each unlock applies only to the selected section.</p>
            {detail.sections.map((section, index) => (
              <SectionAction key={section.id} section={section} index={index} />
            ))}
          </section>
        )}
      </article>
    </main>
  );
}
export default function ContentReader({ contentId }) {
  const { status, user, authContext } = useAuth();
  if (status === "loading")
    return (
      <main className="wrap reader-page" role="status">
        Restoring session...
      </main>
    );
  return (
    <ReaderBody
      key={`${contentId}:${status}:${user?.id || "guest"}:${authContext || ""}`}
      contentId={contentId}
      status={status}
      userId={user?.id}
      authContext={authContext}
    />
  );
}
