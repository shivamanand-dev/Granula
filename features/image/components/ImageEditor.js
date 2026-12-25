"use client";
import { useEffect, useReducer, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Hand,
  ImagePlus,
  Info,
  Maximize2,
  Minus,
  MousePointer2,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Redo2,
  RotateCcw,
  Trash2,
  Undo2,
} from "lucide-react";
import ImageCanvas from "./ImageCanvas";
import BlurTools from "./BlurTools";
import RegionSidebar from "./RegionSidebar";
import DismissibleNotice from "./DismissibleNotice";
import FloatingNotice from "@/components/ui/FloatingNotice";
import DismissibleAlert from "@/components/ui/DismissibleAlert";
import { initialHistory, regionHistory } from "../state/regions";
import { validateFile } from "../state/validateFile";
import { makeMaskedPreview } from "../utils/maskedPreview";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { getCurrentUser } from "@/lib/api/auth";
import { getOwnedImage, uploadImage } from "../services/image.service";
import {
  clearUploadRecovery,
  fingerprintUpload,
  readUploadRecovery,
  saveUploadRecovery,
} from "../services/uploadRecovery";

function Tool({ label, icon: Icon, active, disabled, onClick }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon size={17} aria-hidden="true" />
    </button>
  );
}

export default function ImageEditor() {
  const router = useRouter();
  const { user } = useAuth();
  const [source, setSource] = useState(null);
  const [metadata, setMetadata] = useState({
    title: "",
    description: "",
    category: "",
  });
  const [history, dispatch] = useReducer(regionHistory, initialHistory);
  const [selected, setSelected] = useState(null);
  const [tool, setTool] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [sidebar, setSidebar] = useState(true);
  const [preview, setPreview] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [preparingPreview, setPreparingPreview] = useState(false);
  const [ai, setAi] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [recovery, setRecovery] = useState(null);
  const [recoveryLoaded, setRecoveryLoaded] = useState(false);
  const [recoveryError, setRecoveryError] = useState("");
  const [storageWarning, setStorageWarning] = useState("");
  const input = useRef(null);
  const serial = useRef(0);
  const attempt = useRef(0);
  const previewAttempt = useRef(0);
  const uploadIntent = useRef(null);
  const uploadInFlight = useRef(false);
  const uploadAbort = useRef(null);
  const regions = history.present;

  useEffect(() => {
    let current = true;
    queueMicrotask(() => {
      if (!current || !user?.id) return;
      try {
        setRecovery(readUploadRecovery(window.localStorage, user.id));
        setRecoveryError("");
      } catch (problem) {
        if (
          problem.name === "SecurityError" ||
          problem.name === "QuotaExceededError"
        )
          setStorageWarning(
            "Browser storage is unavailable; upload recovery will only work while this page stays open.",
          );
        else
          setRecoveryError(
            problem.message || "Upload recovery storage is unavailable.",
          );
      } finally {
        setRecoveryLoaded(true);
      }
    });
    return () => {
      current = false;
    };
  }, [user?.id]);

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  useEffect(
    () => () => {
      if (source?.url) URL.revokeObjectURL(source.url);
    },
    [source],
  );
  useEffect(
    () => () => {
      attempt.current += 1;
      previewAttempt.current += 1;
      uploadAbort.current?.abort();
    },
    [],
  );
  useEffect(() => {
    if (!source) return;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [source]);
  useEffect(() => {
    function key(event) {
      const tag = event.target?.tagName;
      if (
        ["INPUT", "TEXTAREA", "SELECT"].includes(tag) ||
        event.target?.isContentEditable
      )
        return;
      if (preview || preparingPreview) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        dispatch({ type: event.shiftKey ? "redo" : "undo" });
      } else if (
        !preview &&
        selected &&
        ["Delete", "Backspace"].includes(event.key)
      ) {
        event.preventDefault();
        dispatch({ type: "remove", id: selected });
        setSelected(null);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [selected, preview, preparingPreview]);
  async function choose(files) {
    if (uploading || uncertain) {
      setError(
        "Resolve the previous upload before selecting a different image.",
      );
      return;
    }
    if (files.length !== 1) {
      setError("Choose one image at a time.");
      return;
    }
    const file = files[0];
    const validationError = validateFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (
      source &&
      !window.confirm("Replace this image and discard its local regions?")
    )
      return;
    const current = ++attempt.current;
    const url = URL.createObjectURL(file);
    try {
      const image = new window.Image();
      image.src = url;
      await image.decode();
      if (current !== attempt.current) {
        URL.revokeObjectURL(url);
        return;
      }
      if (!image.naturalWidth || !image.naturalHeight)
        throw new Error("Invalid dimensions");
      setSource({
        file,
        url,
        width: image.naturalWidth,
        height: image.naturalHeight,
      });
      dispatch({
        type: "reset",
        dimensions: { width: image.naturalWidth, height: image.naturalHeight },
      });
      setSelected(null);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setPreview(false);
      setPreviewUrl(null);
      setAi(false);
      setError("");
    } catch {
      URL.revokeObjectURL(url);
      if (current === attempt.current)
        setError("This image could not be decoded. Choose another file.");
    }
  }
  async function upload() {
    if (!source || !recoveryLoaded || uploadInFlight.current) return;
    if (recoveryError) {
      setError(
        "Resolve the upload recovery warning before starting another upload.",
      );
      return;
    }
    if (recovery?.contentId) {
      setError("Reopen the confirmed draft before starting another upload.");
      return;
    }
    if (recovery && Date.now() - recovery.createdAt >= 24 * 60 * 60 * 1000) {
      setError(
        "The recovery key may have expired. Check Studio before deciding whether to discard the recovery record.",
      );
      return;
    }
    const title = metadata.title.trim();
    const description = metadata.description.trim();
    const category = metadata.category.trim();
    if (
      !title ||
      title.length > 160 ||
      description.length > 1000 ||
      (category &&
        (category.length > 48 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category)))
    ) {
      setError(
        "Enter a valid title, description and category slug before uploading.",
      );
      return;
    }
    const previous = uploadIntent.current;
    if (
      previous &&
      (previous.file !== source.file ||
        previous.title !== title ||
        previous.description !== description ||
        previous.category !== category)
    ) {
      setError(
        "The previous upload may have succeeded. Restore its original inputs before retrying.",
      );
      return;
    }
    if (
      !previous &&
      regions.length &&
      !window.confirm(
        "Uploading uses the server's canonical image. Local regions will be cleared to avoid incorrect coordinates. Continue?",
      )
    )
      return;
    const intent = previous || {
      file: source.file,
      title,
      description,
      category,
      key: recovery?.key || crypto.randomUUID(),
    };
    uploadIntent.current = intent;
    uploadInFlight.current = true;
    setUploading(true);
    setError("");
    let confirmedUpload = false;
    let requestStarted = false;
    const currentAttempt = attempt.current;
    const abort = new AbortController();
    uploadAbort.current = abort;
    const timeout = setTimeout(() => abort.abort(), 60000);
    try {
      const session = await getCurrentUser({ signal: abort.signal });
      if (session.user.id !== user?.id)
        throw new Error("Your account changed. Reload before uploading.");
      const payloadHash = await fingerprintUpload(intent.file, intent);
      if (abort.signal.aborted)
        throw new DOMException(
          "Upload preparation was cancelled.",
          "AbortError",
        );
      if (recovery && recovery.payloadHash !== payloadHash) {
        setError(
          "This image or metadata does not match the uncertain upload. Reselect the original file and enter the same details.",
        );
        uploadIntent.current = null;
        return;
      }
      if (currentAttempt !== attempt.current) return;
      const record = {
        key: intent.key,
        payloadHash,
        createdAt: recovery?.createdAt || Date.now(),
        contentId: null,
      };
      try {
        const stored = readUploadRecovery(window.localStorage, user.id);
        if (
          stored &&
          (stored.key !== record.key ||
            stored.payloadHash !== record.payloadHash)
        ) {
          setRecovery(stored);
          uploadIntent.current = null;
          setError(
            "Another upload recovery record exists. Review it before starting this upload.",
          );
          return;
        }
        saveUploadRecovery(window.localStorage, user.id, record);
      } catch (problem) {
        if (
          problem.name === "SecurityError" ||
          problem.name === "QuotaExceededError"
        )
          setStorageWarning(
            "Browser storage is unavailable; upload recovery will only work while this page stays open.",
          );
        else {
          setRecoveryError(
            problem.message || "The upload recovery record is invalid.",
          );
          uploadIntent.current = null;
          return;
        }
      }
      setRecovery(record);
      const form = new FormData();
      form.append("title", intent.title);
      if (intent.description) form.append("description", intent.description);
      if (intent.category) form.append("category", intent.category);
      form.append("file", intent.file);
      requestStarted = true;
      const result = await uploadImage({
        form,
        context: session.context,
        key: intent.key,
        signal: abort.signal,
      });
      confirmedUpload = true;
      const confirmedRecord = { ...record, contentId: result.id };
      try {
        saveUploadRecovery(window.localStorage, user.id, confirmedRecord);
      } catch {
        setStorageWarning(
          "Browser storage is unavailable; check Studio if you leave this page.",
        );
      }
      if (currentAttempt !== attempt.current) return;
      setRecovery(confirmedRecord);
      await getOwnedImage(result.id, {
        context: session.context,
        signal: abort.signal,
      });
      if (currentAttempt !== attempt.current) return;
      uploadIntent.current = null;
      setUncertain(false);
      router.replace(`/studio/image/${result.id}`);
    } catch (problem) {
      if (currentAttempt !== attempt.current) return;
      const ambiguous =
        confirmedUpload ||
        !!recovery ||
        !!previous ||
        (requestStarted &&
          (!problem.status ||
            problem.status >= 500 ||
            problem.code === "IDEMPOTENCY_IN_PROGRESS" ||
            problem.code === "IDEMPOTENCY_CONFLICT"));
      setUncertain(ambiguous);
      if (!ambiguous) {
        uploadIntent.current = null;
        try {
          clearUploadRecovery(window.localStorage, user.id);
        } catch {
          /* Keep the editor usable if browser storage fails. */
        }
        setRecovery(null);
      }
      setError(
        ambiguous
          ? "The upload outcome is uncertain. Retry the same image and details; the original idempotency key will be reused."
          : problem.message,
      );
    } finally {
      clearTimeout(timeout);
      if (uploadAbort.current === abort) uploadAbort.current = null;
      uploadInFlight.current = false;
      if (currentAttempt === attempt.current) setUploading(false);
    }
  }
  function commit(kind, rect, id) {
    setError("");
    if (kind === "draw") {
      const localId = `local-${++serial.current}`;
      dispatch({
        type: "add",
        region: {
          localId,
          selection: { kind: "image_region", rect },
          price_minor: null,
        },
      });
      setSelected(localId);
      setTool("select");
    } else
      dispatch({
        type: "update",
        id,
        patch: { selection: { kind: "image_region", rect } },
      });
  }
  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };
  async function togglePreview() {
    if (preview) {
      setPreview(false);
      setPreviewUrl(null);
      return;
    }
    if (!source || preparingPreview) return;
    const version = ++previewAttempt.current;
    setPreparingPreview(true);
    setError("");
    try {
      const url = await makeMaskedPreview(source, regions);
      if (version !== previewAttempt.current) {
        URL.revokeObjectURL(url);
        return;
      }
      setPreviewUrl(url);
      setPreview(true);
    } catch (problem) {
      if (version === previewAttempt.current)
        setError(problem.message || "Unable to create the local preview.");
    } finally {
      if (version === previewAttempt.current) setPreparingPreview(false);
    }
  }
  return (
    <div className="image-editor">
      <header className="image-header">
        <button
          type="button"
          aria-label="Go back"
          onClick={() => {
            if (source && !window.confirm("Discard this unsaved local draft?"))
              return;
            if (window.history.length > 1) router.back();
            else router.replace("/explore");
          }}
        >
          <ArrowLeft size={18} />
        </button>
        <strong>Create an image</strong>
        <span className="image-local-state">Unsaved local draft</span>
        <div className="image-header-actions">
          <Link
            href="/studio"
            onClick={(event) => {
              if (
                source &&
                !window.confirm(
                  "Leave this local draft? Unsaved work will be lost.",
                )
              )
                event.preventDefault();
            }}
          >
            My images
          </Link>
          {source && (
            <button
              type="button"
              disabled={preparingPreview || uploading || uncertain}
              onClick={() => input.current?.click()}
            >
              Replace image
            </button>
          )}
          {source && (
            <button
              type="button"
              disabled={
                uploading || preparingPreview || preview || !recoveryLoaded
              }
              onClick={upload}
            >
              {uploading
                ? "Uploading..."
                : uncertain
                  ? "Retry upload"
                  : "Upload draft"}
            </button>
          )}
          <button
            type="button"
            className="image-header-button image-header-button--secondary"
            disabled
            title="Upload the draft before previewing monetized regions"
            onClick={togglePreview}
          >
            {preparingPreview
              ? "Preparing preview..."
              : preview
                ? "Back to editor"
                : "Preview"}
          </button>
          <button
            type="button"
            className="image-header-button image-header-button--primary"
            disabled
            title="Backend publication will be connected later"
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
      <fieldset
        className="image-toolbar"
        role="toolbar"
        aria-label="Image editing tools"
        disabled
        title="Upload the draft to enable image editing tools"
      >
        <Tool
          label="Undo"
          icon={Undo2}
          disabled={!history.past.length || preview}
          onClick={() => dispatch({ type: "undo" })}
        />
        <Tool
          label="Redo"
          icon={Redo2}
          disabled={!history.future.length || preview}
          onClick={() => dispatch({ type: "redo" })}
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
            disabled={!source || preview}
            onClick={() => setTool(value)}
          />
        ))}
        <Tool
          label="Delete selected region"
          icon={Trash2}
          disabled={!selected || preview}
          onClick={() => {
            dispatch({ type: "remove", id: selected });
            setSelected(null);
          }}
        />
        <i />
        <BlurTools
          toolbarDisabled
          manualActive={tool === "lock"}
          manualDisabled={!source || preview}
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
          onClick={() =>
            setZoom((value) =>
              Math.max(0.25, Math.round((value - 0.25) * 100) / 100),
            )
          }
        />
        <span>{Math.round(zoom * 100)}%</span>
        <Tool
          label="Zoom in"
          icon={Plus}
          disabled={!source}
          onClick={() =>
            setZoom((value) =>
              Math.min(4, Math.round((value + 0.25) * 100) / 100),
            )
          }
        />
        <Tool
          label="Fit to workspace"
          icon={Maximize2}
          disabled={!source}
          onClick={resetView}
        />
        <Tool
          label="Reset zoom"
          icon={RotateCcw}
          disabled={!source}
          onClick={resetView}
        />
      </fieldset>
      {source && !preview && (
        <DismissibleNotice>
          <strong>One more step:</strong> Add a title and upload your draft to
          select and price regions.
        </DismissibleNotice>
      )}
      {(recovery || recoveryError) && (
        <DismissibleAlert key={recoveryError || recovery?.contentId || "uncertain-upload"} tone="warning">
          <Info size={17} aria-hidden="true" />
          <span>
            {recoveryError ||
              (recovery.contentId
                ? "A previous upload has a confirmed draft. Reopen it before starting another upload."
                : "A previous upload may have succeeded. Reselect the same file and enter the same details to retry safely, or check Studio.")}
          </span>
          {recovery?.contentId && (
            <Link href={`/studio/image/${recovery.contentId}`}>
              Reopen draft
            </Link>
          )}
          <Link href="/studio">Check Studio</Link>
          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  "Discard this recovery record? An earlier upload may already have created a draft, and a new upload could create a duplicate.",
                )
              ) {
                try {
                  clearUploadRecovery(window.localStorage, user.id);
                  setRecovery(null);
                  setRecoveryError("");
                  setUncertain(false);
                  uploadIntent.current = null;
                } catch {
                  setRecoveryError("Could not remove the recovery record.");
                }
              }
            }}
          >
            Discard recovery
          </button>
        </DismissibleAlert>
      )}
      {storageWarning && (
        <FloatingNotice tone="warning" onDismiss={() => setStorageWarning("")}>
          {storageWarning}
        </FloatingNotice>
      )}
      {preview && (
        <div className="image-preview-note">
          Local preview — not published. This visual mask is not a secure public
          preview.
        </div>
      )}
      <input
        ref={input}
        className="image-file"
        type="file"
        disabled={uploading || uncertain}
        accept="image/jpeg,image/png,image/webp"
        aria-label="Choose image"
        onChange={(event) => {
          if (event.target.files.length) choose(event.target.files);
          event.target.value = "";
        }}
      />
      <main className="image-workspace" inert={uploading || uncertain}>
        {preparingPreview ? (
          <div className="image-upload-wrap" role="status">
            Preparing masked preview...
          </div>
        ) : source ? (
          <ImageCanvas
            source={
              preview
                ? {
                    url: previewUrl,
                    width: source.width,
                    height: source.height,
                  }
                : source
            }
            regions={regions}
            selected={selected}
            setSelected={setSelected}
            tool={null}
            zoom={zoom}
            pan={pan}
            setPan={setPan}
            preview={preview}
            commit={commit}
            setError={setError}
          />
        ) : (
          <div className="image-upload-wrap">
            <div>
              <span className="image-upload-icon">
                <ImagePlus size={25} />
              </span>
              <h1>Create an image</h1>
              <p>Upload an image and choose which parts are worth unlocking.</p>
              <div
                className={`image-upload ${dragging ? "dragging" : ""}`}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  choose(event.dataTransfer.files);
                }}
              >
                <ImagePlus size={27} />
                <strong>Drag and drop your image here</strong>
                <span>or browse files</span>
                <button
                  type="button"
                  className="image-action"
                  onClick={() => input.current?.click()}
                >
                  Choose image
                </button>
                <small>JPEG, PNG or WebP · Up to 10 MB</small>
              </div>
            </div>
          </div>
        )}
        {sidebar && source && !preview && !preparingPreview && (
          <RegionSidebar
            regions={regions}
            selected={selected}
            setSelected={setSelected}
            remove={(id) => {
              dispatch({ type: "remove", id });
              if (selected === id) setSelected(null);
            }}
            size={source}
            update={(id, patch) => dispatch({ type: "update", id, patch })}
            ai={ai}
            uploadRequired
            metadata={metadata}
            setMetadata={setMetadata}
          />
        )}
      </main>
      {error && (
        <FloatingNotice onDismiss={() => setError("")}>{error}</FloatingNotice>
      )}
      <footer className="image-status">
        <span>
          {source
            ? `${source.width} × ${source.height} px · ${source.file.type.split("/")[1].toUpperCase()} · ${(source.file.size / 1048576).toFixed(2)} MB`
            : "No image selected"}{" "}
          · {Math.round(zoom * 100)}%
        </span>
        <span>{regions.length} monetized regions · Unsaved draft</span>
      </footer>
    </div>
  );
}
