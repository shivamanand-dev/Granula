"use client";
import { useState } from "react";
import Brand from "./Brand";

export default function Navbar() {
  const [open, setOpen] = useState(false);
  return (
    <header className="nav">
      <div className="nav-inner">
        <Brand />
        <nav className="desktop-nav" aria-label="Main navigation">
          <a href="#discover">Explore</a>
          <a href="#how">How it works</a>
          <a href="#creators">For creators</a>
        </nav>
        <div className="nav-actions">
          <a href="#creators" className="login">
            For creators
          </a>
          <a href="#demo" className="button dark small">
            Try the demo <span>?</span>
          </a>
        </div>
        <button
          className="menu-button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? "×" : "?"}
        </button>
      </div>
      {open && (
        <nav className="mobile-nav" aria-label="Mobile navigation">
          {[
            ["Explore", "#discover"],
            ["How it works", "#how"],
            ["For creators", "#creators"],
            ["Try the demo", "#demo"],
          ].map(([label, url]) => (
            <a key={label} href={url} onClick={() => setOpen(false)}>
              {label} <span>?</span>
            </a>
          ))}
        </nav>
      )}
    </header>
  );
}
