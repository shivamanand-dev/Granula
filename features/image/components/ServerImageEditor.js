"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Hand,
  Maximize2,
  Minus,
  MousePointer2,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Redo2,
  Trash2,
  Undo2,
} from "lucide-react";
import { getCurrentUser } from "@/lib/api/auth";
import {
  createSection,
  deleteSection,
  getOwnedImage,
  getOwnerOriginal,
  updateMetadata,
  updateSection,
} from "../services/image.service";
import { makeMaskedPreview } from "../utils/maskedPreview";
import ImageCanvas from "./ImageCanvas";
import BlurTools from "./BlurTools";
import RegionSidebar from "./RegionSidebar";

function Tool({ label, icon: Icon, disabled, active, onClick }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon size={17} aria-hidden="true" />
    </button>
  );
}

export default function ServerImageEditor({ user, contentId }) {
  const [content, setContent] = useState(null);
  const [source, setSource] = useState(null);
  const [metadata, setMetadata] = useState({
    title: "",
    description: "",
    category: "",
  });
  const [selected, setSelected] = useState(null);
  const [tool, setTool] = useState("lock");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [sidebar, setSidebar] = useState(true);
  const [ai, setAi] = useState(false);
  const [preview, setPreview] = useState(null);
  const [status, setStatus] = useState("Loading...");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const mounted = useRef(true);
  const active = useRef(false);
  const snapshot = useRef(null);
  const context = useRef(null);
  const controller = useRef(null);
  const previewVersion = useRef(0);
  const regions =
    content?.sections.map((section) => ({
      localId: section.id,
      selection: section.selection,
      price_minor: section.price_minor,
    })) || [];
  const geometryEditable =
    content?.status === "draft" && !content.first_published_at;

  useEffect(
    () => () => {
      if (source?.url) URL.revokeObjectURL(source.url);
    },
    [source],
  );
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  useEffect(() => {
    mounted.current = true;
    const abort = new AbortController();
    controller.current = abort;
    async function load() {
      try {
        const session = await getCurrentUser({ signal: abort.signal });
        if (session.user.id !== user.id)
          throw new Error("Your account changed. Reload the editor.");
        const data = await getOwnedImage(contentId, {
          context: session.context,
          signal: abort.signal,
        });
        const blob = await getOwnerOriginal(contentId, {
          context: session.context,
          revision: data.revision,
          signal: abort.signal,
        });
        const url = URL.createObjectURL(blob);
        try {
          const image = new window.Image();
          image.src = url;
          await image.decode();
          if (
            abort.signal.aborted ||
            image.naturalWidth !== data.image.width ||
            image.naturalHeight !== data.image.height
          )
            throw new Error("The canonical image dimensions do not match.");
          snapshot.current = data;
          context.current = session.context;
          setContent(data);
          setSource({
            url,
            width: data.image.width,
            height: data.image.height,
            file: blob,
          });
          setMetadata({
            title: data.title,
            description: data.description,
            category: data.category || "",
          });
          setStatus("Saved");
          setError("");
        } catch (problem) {
          URL.revokeObjectURL(url);
          throw problem;
        }
      } catch (problem) {
        if (!abort.signal.aborted) {
          setStatus("Load failed");
          setError(problem.message || "Unable to load the image.");
        }
      }
    }
    load();
    return () => {
      mounted.current = false;
      previewVersion.current += 1;
      abort.abort();
    };
  }, [contentId, retry, user.id]);

  const persist = useCallback(
    async (operation) => {
      if (active.current || !snapshot.current || !context.current) return;
      active.current = true;
      setBusy(true);
      setStatus("Saving...");
      setError("");
      try {
        const session = await getCurrentUser({
          signal: controller.current?.signal,
        });
        if (
          session.user.id !== user.id ||
          session.context !== context.current
        ) {
          const changed = new Error("Your session changed. Sign in again.");
          changed.code = "AUTH_CONTEXT_CHANGED";
          throw changed;
        }
        const options = {
          context: context.current,
          revision: snapshot.current.revision,
          signal: controller.current?.signal,
        };
        await operation(options);
        const next = await getOwnedImage(contentId, {
          context: context.current,
          signal: controller.current?.signal,
        });
        if (!mounted.current) return;
        snapshot.current = next;
        setContent(next);
        setMetadata({
          title: next.title,
          description: next.description,
          category: next.category || "",
        });
        setStatus("Saved");
        previewVersion.current += 1;
        setPreview(null);
      } catch (problem) {
        if (!mounted.current) return;
        if (
          problem.status === 401 ||
          problem.code === "AUTH_CONTEXT_CHANGED" ||
          problem.code === "AUTH_CONTEXT_REQUIRED"
        ) {
          controller.current?.abort();
          snapshot.current = null;
          context.current = null;
          previewVersion.current += 1;
          setPreview(null);
          setSource(null);
          setContent(null);
          setStatus("Session expired");
          setError(
            "Your session changed or expired. Sign in again to access this draft.",
          );
          return;
        }
        setStatus("Synchronization required");
        setError(
          `${problem.message || "Save failed."} Reload the server draft before making further changes; your input may need to be reapplied.`,
        );
      } finally {
        active.current = false;
        if (mounted.current) setBusy(false);
      }
    },
    [contentId, user.id],
  );

  function commit(kind, rect, sectionId) {
    if (!geometryEditable || status !== "Saved") return;
    if (kind === "draw")
      persist((options) =>
        createSection(
          contentId,
          { selection: { kind: "image_region", rect }, price_minor: null },
          options,
        ),
      );
    else
      persist((options) =>
        updateSection(
          contentId,
          sectionId,
          { selection: { kind: "image_region", rect } },
          options,
        ),
      );
  }
  function update(id, patch) {
    if (status !== "Saved") return;
    const region = regions.find((item) => item.localId === id);
    if (!region) return;
    const body = {};
    if (
      geometryEditable &&
      patch.selection &&
      JSON.stringify(patch.selection) !== JSON.stringify(region.selection)
    )
      body.selection = patch.selection;
    if (
      Object.hasOwn(patch, "price_minor") &&
      patch.price_minor !== region.price_minor
    )
      body.price_minor = patch.price_minor;
    if (!Object.keys(body).length) return;
    persist((options) => updateSection(contentId, id, body, options));
  }
  async function togglePreview() {
    if (preview) {
      setPreview(null);
      return;
    }
    if (!source || busy) return;
    const version = ++previewVersion.current;
    setBusy(true);
    try {
      const url = await makeMaskedPreview(source, regions);
      if (!mounted.current || version !== previewVersion.current)
        URL.revokeObjectURL(url);
      else setPreview(url);
    } catch (problem) {
      if (mounted.current) setError(problem.message);
    } finally {
      if (mounted.current && version === previewVersion.current) setBusy(false);
    }
  }
  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };
  const locked = busy || status !== "Saved";
  return (
    <div className="image-editor">
      <header className="image-header">
        <Link href="/studio" aria-label="Back to studio">
          <ArrowLeft size={18} />
        </Link>
        <strong>{content?.title || "Image editor"}</strong>
        <span className="image-local-state" role="status">
          {status}
        </span>
        <div className="image-header-actions">
          <button
            type="button"
            disabled={!source || busy}
            onClick={togglePreview}
          >
            {preview ? "Back to editor" : "Preview"}
          </button>
          <button
            type="button"
            disabled
            title="Publication is available in a later phase"
          >
            Publish
          </button>
          <Tool
            label={sidebar ? "Close sidebar" : "Open sidebar"}
            icon={sidebar ? PanelRightClose : PanelRightOpen}
            onClick={() => setSidebar(!sidebar)}
          />
        </div>
      </header>
      <div
        className="image-toolbar"
        role="toolbar"
        aria-label="Image editing tools"
      >
        <Tool
          label="Undo server changes is not available"
          icon={Undo2}
          disabled
        />
        <Tool
          label="Redo server changes is not available"
          icon={Redo2}
          disabled
        />
        <i />
        {[
          ["select", "Select", MousePointer2],
          ["pan", "Pan", Hand],
        ].map(([value, label, Icon]) => (
          <Tool
            key={value}
            label={label}
            icon={Icon}
            active={tool === value}
            disabled={!source || locked || !!preview}
            onClick={() => setTool(value)}
          />
        ))}
        <Tool
          label="Delete selected region"
          icon={Trash2}
          disabled={!selected || !geometryEditable || locked || !!preview}
          onClick={() => {
            if (window.confirm("Delete this region?"))
              persist((options) => deleteSection(contentId, selected, options));
          }}
        />
        <i />
        <BlurTools
          manualActive={tool === "lock"}
          manualDisabled={!source || locked || !!preview || !geometryEditable}
          onManual={() => {
            setTool("lock");
            setAi(false);
          }}
          aiOpen={ai}
          onAi={() => {
            setSidebar(true);
            setAi((current) => !current);
          }}
        />
        <i />
        <Tool
          label="Zoom out"
          icon={Minus}
          disabled={!source}
          onClick={() => setZoom((value) => Math.max(0.25, value - 0.25))}
        />
        <span>{Math.round(zoom * 100)}%</span>
        <Tool
          label="Zoom in"
          icon={Plus}
          disabled={!source}
          onClick={() => setZoom((value) => Math.min(4, value + 0.25))}
        />
        <Tool
          label="Fit to workspace"
          icon={Maximize2}
          disabled={!source}
          onClick={resetView}
        />
      </div>
      {preview && (
        <div className="image-preview-note">
          Local preview — not published. This is not a secure public preview.
        </div>
      )}
      <main className="image-workspace">
        {source && content ? (
          <div className="image-stage-container" inert={locked}>
            <ImageCanvas
              source={
                preview
                  ? { url: preview, width: source.width, height: source.height }
                  : source
              }
              regions={regions}
              selected={selected}
              setSelected={setSelected}
              tool={geometryEditable ? tool : "pan"}
              zoom={zoom}
              pan={pan}
              setPan={setPan}
              preview={!!preview}
              commit={commit}
              setError={setError}
            />
          </div>
        ) : (
          <div className="image-upload-wrap" role="status">
            {error ? "Image unavailable." : "Loading canonical image..."}
          </div>
        )}
        {sidebar && source && !preview && (
          <RegionSidebar
            regions={regions}
            selected={selected}
            setSelected={setSelected}
            remove={(id) => {
              if (window.confirm("Delete this region?"))
                persist((options) => deleteSection(contentId, id, options));
            }}
            size={source}
            update={update}
            ai={ai}
            metadata={metadata}
            setMetadata={(next) => {
              setMetadata(next);
              if (status === "Saved") setStatus("Unsaved changes");
            }}
            serverMode
            geometryEditable={geometryEditable}
            busy={busy || status === "Synchronization required"}
            saveMetadata={() => {
              const title = metadata.title.trim();
              const description = metadata.description.trim();
              const category = metadata.category.trim();
              if (
                !title ||
                title.length > 160 ||
                description.length > 1000 ||
                (category &&
                  (category.length > 48 ||
                    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category)))
              ) {
                setError("Enter valid metadata before saving.");
                return;
              }
              persist((options) =>
                updateMetadata(
                  contentId,
                  { title, description, category: category || null },
                  options,
                ),
              );
            }}
          />
        )}
      </main>
      {error && (
        <div className="image-error" role="alert">
          {error}{" "}
          <button
            type="button"
            onClick={() => {
              if (
                !window.confirm(
                  "Reload the server draft and discard any unconfirmed local input?",
                )
              )
                return;
              setContent(null);
              setSource(null);
              setStatus("Loading...");
              setRetry((value) => value + 1);
            }}
          >
            Reload server draft
          </button>
        </div>
      )}
      <footer className="image-status">
        <span>
          {source
            ? `${source.width} × ${source.height} px · PNG`
            : "No image loaded"}{" "}
          · {Math.round(zoom * 100)}%
        </span>
        <span>
          {regions.length} monetized regions · {status}
        </span>
      </footer>
    </div>
  );
}
