"use client";

import { useEffect } from "react";
import { beginLoading } from "@/lib/loadingProgress";

export default function Loading() {
  useEffect(() => beginLoading(), []);
  return <main className="wrap page-loading" role="status">Loading…</main>;
}
