"use client";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import FloatingNotice from "@/components/ui/FloatingNotice";
import {
  AnimatePresence,
  motion,
  useIsPresent,
  useReducedMotion,
} from "motion/react";
import { getDropdownAnimation } from "@/config/dropdown.animation";
import "./profile-dropdown.css";

function ProfileMenu({ id, children }) {
  const reducedMotion = useReducedMotion();
  const isPresent = useIsPresent();

  return (
    <motion.div
      id={id}
      className="profile-menu"
      style={{ transformOrigin: "top right" }}
      aria-hidden={!isPresent}
      inert={!isPresent}
      {...getDropdownAnimation(reducedMotion)}
    >
      {children}
    </motion.div>
  );
}

export function initials(name = "") {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export default function ProfileDropdown({ user, open, onOpenChange }) {
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");
  const { logout } = useAuth();
  const router = useRouter();
  const root = useRef(null);
  const trigger = useRef(null);
  const menuId = useId();
  useEffect(() => {
    if (!open) return;
    function outside(event) {
      if (!root.current?.contains(event.target)) onOpenChange(false);
    }
    function keyboard(event) {
      if (event.key === "Escape") {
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
    <div className="profile-dropdown" ref={root}>
      <button
        ref={trigger}
        className="profile-trigger"
        aria-label="Account menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => onOpenChange(!open)}
      >
        <span className="profile-avatar">
          {user.image ? (
            <Image src={user.image} alt="" width={34} height={34} unoptimized />
          ) : (
            initials(user.display_name) || (
              <UserRound size={18} aria-hidden="true" />
            )
          )}
        </span>
        <ChevronDown className="profile-chevron" size={14} aria-hidden="true" />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <ProfileMenu id={menuId}>
            <div className="profile-details">
              <strong>{user.display_name}</strong>
              <span>{user.email}</span>
            </div>
            <Link href="/studio" onClick={() => onOpenChange(false)}>
              Creator Studio
            </Link>
            <Link href="/wallet" onClick={() => onOpenChange(false)}>Wallet</Link>
            <Link href="/profile" onClick={() => onOpenChange(false)}>
              My profile
            </Link>
            <button disabled>
              Account settings <small>Coming soon</small>
            </button>
            <button
              disabled={loggingOut}
              onClick={async () => {
                if (loggingOut) return;
                setLoggingOut(true);
                setError("");
                try {
                  await logout();
                  router.replace("/login");
                  router.refresh();
                } catch (problem) {
                  setError(
                    problem.message || "Unable to log out. Please try again.",
                  );
                } finally {
                  setLoggingOut(false);
                }
              }}
            >
              {loggingOut ? "Logging out..." : "Log out"}
            </button>
            {error && <FloatingNotice onDismiss={() => setError("")}>{error}</FloatingNotice>}
          </ProfileMenu>
        )}
      </AnimatePresence>
    </div>
  );
}
