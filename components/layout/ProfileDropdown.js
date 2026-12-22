"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, UserRound } from "lucide-react";
import Image from "next/image";

export function initials(name = "") {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export default function ProfileDropdown({ user }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  useEffect(() => {
    if (!open) return;
    function outside(event) {
      if (!root.current?.contains(event.target)) setOpen(false);
    }
    function keyboard(event) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", keyboard);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", keyboard);
    };
  }, [open]);
  return (
    <div className="profile-dropdown" ref={root}>
      <button
        ref={trigger}
        className="profile-trigger"
        aria-label="Account menu"
        aria-expanded={open}
        aria-controls="profile-menu"
        onClick={() => setOpen(!open)}
      >
        <span className="profile-avatar">
          {user.image ? (
            <Image src={user.image} alt="" width={34} height={34} unoptimized />
          ) : (
            initials(user.name) || <UserRound size={18} aria-hidden="true" />
          )}
        </span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div id="profile-menu" className="profile-menu">
          <div className="profile-details">
            <strong>{user.name}</strong>
            <span>{user.email}</span>
          </div>
          <button disabled>
            My profile <small>Coming soon</small>
          </button>
          <button disabled>
            Account settings <small>Coming soon</small>
          </button>
          <button disabled>
            Log out <small>Not connected</small>
          </button>
        </div>
      )}
    </div>
  );
}
