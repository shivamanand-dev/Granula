"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import {
  $getNodeByKey,
  $getRoot,
  $getSelection,
  $isRangeSelection,
  $setSelection,
  COMMAND_PRIORITY_CRITICAL,
  FORMAT_TEXT_COMMAND,
  REDO_COMMAND,
  UNDO_COMMAND,
} from "lexical";
import { MarkNode } from "@lexical/mark";
import {
  ArrowLeft,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  LockKeyhole,
  Undo2,
  Redo2,
  PanelRightClose,
  PanelRightOpen,
  Trash2,
} from "lucide-react";
import {
  $indexMonetization,
  $monetizeSelection,
  $removeMonetization,
} from "../utils/annotations";
import { createDocumentHistory } from "../utils/history";
import { formatPricePaise, parsePricePaise } from "../utils/price";

const lexicalConfig = {
  namespace: "GranulaBlogEditor",
  nodes: [MarkNode],
  theme: {
    paragraph: "blog-paragraph",
    text: {
      bold: "blog-bold",
      italic: "blog-italic",
      underline: "blog-underline",
      strikethrough: "blog-strike",
    },
    mark: "blog-mark",
  },
  onError(error) {
    throw error;
  },
};

function EditorControls() {
  const [editor] = useLexicalComposerContext();
  const [sections, setSections] = useState([]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [dialog, setDialog] = useState(null);
  const [error, setError] = useState("");
  const [stats, setStats] = useState({ words: 0, characters: 0 });
  const sectionsRef = useRef([]);
  const pendingRef = useRef(null);
  const revisionRef = useRef(0);
  const restoringRef = useRef(false);
  const historyRef = useRef(null);
  const dialogRef = useRef(null);
  const hasUnsavedChanges = useRef(false);

  useEffect(() => {
    function warnBeforeLeaving(event) {
      if (!hasUnsavedChanges.current) return;
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, []);

  const restoreHistory = useCallback((direction) => {
    if (!historyRef.current) return;
    restoringRef.current = true;
    const restored = historyRef.current[direction]();
    if (restored) {
      sectionsRef.current = restored;
      setSections(restored);
      revisionRef.current += 1;
    }
    queueMicrotask(() => {
      restoringRef.current = false;
    });
  }, []);

  useEffect(() => {
    historyRef.current = createDocumentHistory(editor);
    const unregister = editor.registerUpdateListener(
      ({ editorState, dirtyElements, dirtyLeaves }) => {
        editorState.read(() => {
          const text = $getRoot().getTextContent();
          setStats({
            words: text.trim() ? text.trim().split(/\s+/u).length : 0,
            characters: Array.from(text).length,
          });
        });
        if (restoringRef.current || (!dirtyElements.size && !dirtyLeaves.size))
          return;
        hasUnsavedChanges.current = true;
        revisionRef.current += 1;
        const ids = editorState.read(() => $indexMonetization());
        const source = pendingRef.current || sectionsRef.current;
        const next = source.filter((section) => ids.has(section.id));
        pendingRef.current = null;
        sectionsRef.current = next;
        setSections(next);
        historyRef.current?.record(next);
      },
    );
    const undo = editor.registerCommand(
      UNDO_COMMAND,
      () => {
        restoreHistory("undo");
        return true;
      },
      COMMAND_PRIORITY_CRITICAL,
    );
    const redo = editor.registerCommand(
      REDO_COMMAND,
      () => {
        restoreHistory("redo");
        return true;
      },
      COMMAND_PRIORITY_CRITICAL,
    );
    return () => {
      unregister();
      undo();
      redo();
    };
  }, [editor, restoreHistory]);

  useEffect(() => {
    if (dialog && dialogRef.current && !dialogRef.current.open)
      dialogRef.current.showModal();
  }, [dialog]);

  function openSelection() {
    setError("");
    editor.getEditorState().read(() => {
      const selection = $getSelection();
      if (
        !$isRangeSelection(selection) ||
        selection.isCollapsed() ||
        !selection.getTextContent().trim()
      ) {
        setError("Select text to monetize.");
        return;
      }
      setDialog({
        selection: selection.clone(),
        revision: revisionRef.current,
        text: selection.getTextContent(),
        price: "",
        label: "",
        teaser: "",
      });
    });
  }

  function confirmSelection(event) {
    event.preventDefault();
    try {
      const pricePaise = parsePricePaise(dialog.price);
      if (dialog.editId) {
        const next = sectionsRef.current.map((section) =>
          section.id === dialog.editId
            ? {
                ...section,
                pricePaise,
                label: dialog.label.trim(),
                teaser: dialog.teaser.trim(),
                updatedAt: new Date().toISOString(),
              }
            : section,
        );
        sectionsRef.current = next;
        setSections(next);
        historyRef.current?.record(next);
        setDialog(null);
        return;
      }
      if (dialog.revision !== revisionRef.current)
        throw new Error("The selection has changed. Select the text again.");
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const metadata = {
        id,
        pricePaise,
        currency: "INR",
        label: dialog.label.trim(),
        teaser: dialog.teaser.trim(),
        createdAt: now,
        updatedAt: now,
      };
      editor.update(
        () => {
          if (
            !$getNodeByKey(dialog.selection.anchor.key) ||
            !$getNodeByKey(dialog.selection.focus.key)
          )
            throw new Error(
              "The selection is no longer available. Select it again.",
            );
          $setSelection(dialog.selection.clone());
          if ($getSelection().getTextContent() !== dialog.text)
            throw new Error(
              "The selection has changed. Select the text again.",
            );
          $monetizeSelection(id);
          pendingRef.current = [...sectionsRef.current, metadata];
        },
        { discrete: true },
      );
      setDialog(null);
    } catch (problem) {
      pendingRef.current = null;
      setError(problem.message);
    }
  }

  function removeSection(id) {
    editor.update(
      () => {
        $removeMonetization(id);
        pendingRef.current = sectionsRef.current.filter(
          (section) => section.id !== id,
        );
      },
      { discrete: true },
    );
  }

  const tools = [
    ["Bold", Bold, "bold"],
    ["Italic", Italic, "italic"],
    ["Underline", Underline, "underline"],
    ["Strikethrough", Strikethrough, "strikethrough"],
  ];
  return (
    <>
      <header className="blog-header">
        <Link
          href="/explore"
          className="blog-back"
          aria-label="Back to Explore"
          onClick={(event) => {
            if (
              hasUnsavedChanges.current &&
              !window.confirm("Your draft is not saved. Leave the editor?")
            ) {
              event.preventDefault();
            }
          }}
        >
          <ArrowLeft size={18} />
        </Link>
        <strong>Create a blog</strong>
        <span className="blog-save-state">Draft not saved</span>
        <button
          className="blog-sidebar-toggle"
          onClick={() => setSidebarOpen(!sidebarOpen)}
          aria-label={
            sidebarOpen
              ? "Close monetization sidebar"
              : "Open monetization sidebar"
          }
        >
          {sidebarOpen ? (
            <PanelRightClose size={18} />
          ) : (
            <PanelRightOpen size={18} />
          )}
        </button>
      </header>
      <div
        className="blog-toolbar"
        role="toolbar"
        aria-label="Editor formatting"
      >
        <button
          title="Undo"
          aria-label="Undo"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor.dispatchCommand(UNDO_COMMAND, undefined)}
        >
          <Undo2 size={17} />
        </button>
        <button
          title="Redo"
          aria-label="Redo"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor.dispatchCommand(REDO_COMMAND, undefined)}
        >
          <Redo2 size={17} />
        </button>
        <span className="blog-divider" />
        {tools.map(([label, Icon, format]) => (
          <button
            key={label}
            title={label}
            aria-label={label}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, format)}
          >
            <Icon size={17} />
          </button>
        ))}
        <span className="blog-divider" />
        <button
          className="blog-monetize"
          onMouseDown={(event) => event.preventDefault()}
          onClick={openSelection}
        >
          <LockKeyhole size={16} /> Monetize selection
        </button>
      </div>
      <main className="blog-layout">
        <div className="blog-writing">
          <input
            className="blog-title"
            aria-label="Article title"
            placeholder="Write something valuable."
            onChange={() => {
              hasUnsavedChanges.current = true;
            }}
          />
          <input
            className="blog-subtitle"
            aria-label="Article subtitle"
            placeholder="Add a subtitle..."
            onChange={() => {
              hasUnsavedChanges.current = true;
            }}
          />
          <div className="blog-body">
            <RichTextPlugin
              contentEditable={
                <ContentEditable
                  className="blog-content"
                  aria-label="Article body"
                  aria-placeholder="Start writing..."
                  placeholder={
                    <div className="blog-placeholder">Start writing...</div>
                  }
                />
              }
              ErrorBoundary={LexicalErrorBoundary}
            />
          </div>
        </div>
        {sidebarOpen && (
          <aside className="blog-sidebar">
            <div className="blog-sidebar-title">
              <h2>Monetized sections</h2>
              <button
                aria-label="Close monetization sidebar"
                onClick={() => setSidebarOpen(false)}
              >
                <PanelRightClose size={17} />
              </button>
            </div>
            {sections.length === 0 ? (
              <p className="blog-empty">
                No monetized sections yet. Select part of your article and
                assign a price.
              </p>
            ) : (
              sections.map((section, index) => (
                <section className="blog-section" key={section.id}>
                  <div>
                    <strong>
                      <LockKeyhole size={14} />{" "}
                      {section.label || `Section ${index + 1}`}
                    </strong>
                    <b>{formatPricePaise(section.pricePaise)}</b>
                  </div>
                  <button
                    onClick={() => {
                      setError("");
                      setDialog({
                        editId: section.id,
                        text: "",
                        price: String(section.pricePaise / 100),
                        label: section.label || "",
                        teaser: section.teaser || "",
                      });
                    }}
                  >
                    Edit
                  </button>
                  <button onClick={() => removeSection(section.id)}>
                    <Trash2 size={14} /> Remove
                  </button>
                </section>
              ))
            )}
            <div className="blog-summary">
              <span>
                Total sections <strong>{sections.length}</strong>
              </span>
              <span>
                Total unlock cost{" "}
                <strong>
                  {formatPricePaise(
                    sections.reduce(
                      (sum, section) => sum + section.pricePaise,
                      0,
                    ),
                  )}
                </strong>
              </span>
            </div>
          </aside>
        )}
      </main>
      <footer className="blog-status">
        <span>
          {stats.words} words · {stats.characters} characters ·{" "}
          {Math.ceil(stats.words / 200)} min read
        </span>
        <span>{sections.length} monetized sections · Not saved</span>
      </footer>
      {error && !dialog && (
        <p className="blog-notice" role="alert">
          {error}
        </p>
      )}
      {dialog && (
        <dialog
          className="blog-dialog"
          ref={dialogRef}
          onCancel={() => {
            setDialog(null);
            setError("");
          }}
        >
          <form onSubmit={confirmSelection}>
            <h2>
              {dialog.editId ? "Edit monetization" : "Monetize selection"}
            </h2>
            <p>
              Set the price readers will pay to unlock this part of your
              article.
            </p>
            {dialog.text && (
              <div className="blog-selection-preview">{dialog.text}</div>
            )}
            <label>
              Price in INR
              <input
                required
                inputMode="decimal"
                value={dialog.price}
                onChange={(event) =>
                  setDialog({ ...dialog, price: event.target.value })
                }
              />
            </label>
            <label>
              Section label <span>(optional)</span>
              <input
                value={dialog.label}
                onChange={(event) =>
                  setDialog({ ...dialog, label: event.target.value })
                }
              />
            </label>
            <label>
              Public teaser <span>(optional)</span>
              <input
                value={dialog.teaser}
                onChange={(event) =>
                  setDialog({ ...dialog, teaser: event.target.value })
                }
              />
            </label>
            {error && (
              <p role="alert" className="blog-dialog-error">
                {error}
              </p>
            )}
            <div className="blog-dialog-actions">
              <button
                type="button"
                onClick={() => {
                  setDialog(null);
                  setError("");
                }}
              >
                Cancel
              </button>
              <button type="submit">Confirm</button>
            </div>
          </form>
        </dialog>
      )}
    </>
  );
}

export default function BlogEditor() {
  return (
    <LexicalComposer initialConfig={lexicalConfig}>
      <div className="blog-editor">
        <EditorControls />
      </div>
    </LexicalComposer>
  );
}
