"use client";

import Link from "next/link";
import { ArrowUpRight, CalendarDays, Fingerprint, Mail, UserRound } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

function initials(name) {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join("");
}

function joinedDate(value) {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) return "Not available";
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: "UTC" }).format(new Date(value));
}

export default function ProfilePage() {
  const { user, status, refreshUser } = useAuth();

  if (status === "loading") return <main className="wrap profile-page" role="status">Loading your profile…</main>;
  if (status === "error") return <main className="wrap profile-page"><h1>Profile unavailable</h1><p>We couldn’t load your account details.</p><button className="profile-page-button" type="button" onClick={() => refreshUser().catch(() => {})}>Try again</button></main>;
  if (status !== "authenticated" || !user) return <main className="wrap profile-page"><h1>Your profile</h1><p>Sign in to view your account details.</p><Link className="profile-page-button" href="/login">Sign in</Link></main>;

  const name = typeof user.display_name === "string" ? user.display_name : "";
  const bio = typeof user.bio === "string" ? user.bio.trim() : "";
  return <main className="wrap profile-page">
    <header className="profile-page-heading"><span className="eyebrow">YOUR ACCOUNT</span><h1>A little about you.</h1><p>Your account details, all in one place.</p></header>
    <div className="profile-page-grid">
      <section className="profile-identity" aria-labelledby="profile-name">
        <span className="profile-identity-icon" aria-hidden="true">{initials(name) || <UserRound size={30} />}</span>
        <span className="profile-identity-label">GRANULA MEMBER</span>
        <h2 id="profile-name">{name || "Your profile"}</h2>
        <p>{bio || "No bio added yet."}</p>
        <div className="profile-identity-links"><Link href="/studio">Creator Studio <ArrowUpRight size={15} aria-hidden="true" /></Link><Link href="/wallet">Your wallet <ArrowUpRight size={15} aria-hidden="true" /></Link></div>
      </section>
      <section className="profile-details-card" aria-labelledby="account-details-title">
        <div className="profile-details-header"><div><span className="eyebrow">THE DETAILS</span><h2 id="account-details-title">Account information</h2></div><UserRound size={21} aria-hidden="true" /></div>
        <p className="profile-details-intro">The information associated with your account.</p>
        <dl className="profile-details-list">
          <div><dt><UserRound size={17} aria-hidden="true" /> Display name</dt><dd>{name || "Not available"}</dd></div>
          <div><dt><Mail size={17} aria-hidden="true" /> Email address</dt><dd>{typeof user.email === "string" && user.email ? user.email : "Not available"}</dd></div>
          <div><dt><CalendarDays size={17} aria-hidden="true" /> Member since</dt><dd>{joinedDate(user.created_at)}</dd></div>
          <div><dt><Fingerprint size={17} aria-hidden="true" /> Account ID</dt><dd className="profile-account-id">{typeof user.id === "string" && user.id ? user.id : "Not available"}</dd></div>
          <div><dt><UserRound size={17} aria-hidden="true" /> Bio</dt><dd className="profile-bio">{bio || "Not provided"}</dd></div>
        </dl>
      </section>
    </div>
  </main>;
}
