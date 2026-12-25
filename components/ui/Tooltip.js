"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { tooltipPosition } from "./tooltipPosition";
import "./tooltip.css";

export default function Tooltip({
  title,
  description,
  supportingText,
  note,
  icon: Icon,
  children,
  disabledTrigger = false,
}) {
  const id = useId();
  const anchor = useRef(null);
  const box = useRef(null);
  const timer = useRef(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const reducedMotion = useReducedMotion();

  function close() {
    clearTimeout(timer.current);
    setOpen(false);
  }
  function enter(event) {
    if (event.pointerType === "touch") return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(true), 200);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return;
    const keydown = (event) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("keydown", keydown);
    return () => document.removeEventListener("keydown", keydown);
  }, [open]);
  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      if (!anchor.current || !box.current) return;
      const rect = box.current.getBoundingClientRect();
      setPosition(
        tooltipPosition(anchor.current.getBoundingClientRect(), rect, {
          width: window.innerWidth,
          height: window.innerHeight,
        }),
      );
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open]);

  return (
    <span
      className="ui-tooltip-anchor"
      ref={anchor}
      tabIndex={disabledTrigger ? 0 : undefined}
      aria-describedby={disabledTrigger && open ? id : undefined}
      onPointerEnter={enter}
      onPointerLeave={close}
      onFocus={() => {
        clearTimeout(timer.current);
        setOpen(true);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      {children({ "aria-describedby": open ? id : undefined })}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={box}
                id={id}
                role="tooltip"
                className={`ui-tooltip ui-tooltip--${position?.placement || "below"}`}
                style={{
                  left: position?.left ?? 0,
                  top: position?.top ?? 0,
                  visibility: position ? "visible" : "hidden",
                  "--tooltip-pointer": `${position?.pointer ?? 20}px`,
                }}
                initial={
                  reducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: -4, scale: 0.97 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={
                  reducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: -4, scale: 0.97 }
                }
                transition={{ duration: reducedMotion ? 0.08 : 0.17 }}
              >
                <span className="ui-tooltip-heading">
                  <Icon size={16} aria-hidden="true" />
                  {title}
                </span>
                <span className="ui-tooltip-description">{description}</span>
                <span className="ui-tooltip-support">{supportingText}</span>
                {note && <span className="ui-tooltip-note">{note}</span>}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </span>
  );
}
