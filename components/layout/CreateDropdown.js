"use client";

import { useEffect, useId, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Plus } from "lucide-react";
import {
  AnimatePresence,
  motion,
  useIsPresent,
  useReducedMotion,
} from "motion/react";
import Button from "@/components/ui/Button";
import { CREATE_OPTIONS } from "@/config/create-options.config";
import { getDropdownAnimation } from "@/config/dropdown.animation";
import "./create-dropdown.css";

function CreateMenu({ id, onNavigate }) {
  const reducedMotion = useReducedMotion();
  const isPresent = useIsPresent();
  const pathname = usePathname();

  return (
    <motion.div
      id={id}
      className="create-menu"
      aria-label="Create content"
      aria-hidden={!isPresent}
      inert={!isPresent}
      {...getDropdownAnimation(reducedMotion)}
    >
      <p className="create-menu-heading">Create something valuable.</p>
      {CREATE_OPTIONS.map(
        ({ id: optionId, label, description, icon: Icon, disabled, href }) => {
          const content = (
            <>
              <span className="create-option-icon">
                <Icon size={18} aria-hidden="true" />
              </span>
              <span className="create-option-copy">
                <strong>{label}</strong>
                <span>{description}</span>
              </span>
              {disabled ? (
                <span className="create-coming-soon">Coming soon</span>
              ) : (
                <ArrowRight
                  className="create-option-arrow"
                  size={16}
                  aria-hidden="true"
                />
              )}
            </>
          );
          return disabled ? (
            <button
              key={optionId}
              className="create-option"
              type="button"
              disabled
            >
              {content}
            </button>
          ) : (
            <Link
              key={optionId}
              className="create-option"
              href={optionId === "blog" && (pathname === "/library" || pathname === "/studio") ? `${href}?from=${pathname === "/library" ? "library" : "studio"}` : href}
              onClick={onNavigate}
            >
              {content}
            </Link>
          );
        },
      )}
    </motion.div>
  );
}

export default function CreateDropdown({ open, onOpenChange, onNavigate }) {
  const root = useRef(null);
  const trigger = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    function outside(event) {
      if (!root.current?.contains(event.target)) onOpenChange(false);
    }
    function keyboard(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        onOpenChange(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", keyboard);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", keyboard);
    };
  }, [open, onOpenChange]);

  return (
    <div className="create-dropdown" ref={root}>
      <Button
        ref={trigger}
        type="button"
        className="small create-trigger"
        leadingIcon={Plus}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => onOpenChange(!open)}
      >
        Create
      </Button>
      <AnimatePresence initial={false}>
        {open && <CreateMenu id={id} onNavigate={onNavigate} />}
      </AnimatePresence>
    </div>
  );
}
