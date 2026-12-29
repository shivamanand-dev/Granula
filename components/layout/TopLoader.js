"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { beginLoading, subscribeLoading } from "@/lib/loadingProgress";

function NavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const navigation = useRef(null);
  const timeout = useRef(null);
  const query = search.toString();

  useEffect(() => {
    function finishNavigation() {
      clearTimeout(timeout.current);
      navigation.current?.();
      navigation.current = null;
    }
    function startNavigation() {
      finishNavigation();
      navigation.current = beginLoading();
      // A cancelled navigation must not leave the indicator running indefinitely.
      timeout.current = setTimeout(finishNavigation, 15000);
    }
    function onClick(event) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
      const target = new URL(link.href, window.location.href);
      if (target.origin !== window.location.origin || (target.pathname === window.location.pathname && target.search === window.location.search)) return;
      startNavigation();
    }
    // Next Link handles clicks in React and prevents the native navigation later.
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", startNavigation);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", startNavigation);
      finishNavigation();
    };
  }, []);

  useEffect(() => {
    clearTimeout(timeout.current);
    navigation.current?.();
    navigation.current = null;
  }, [pathname, query]);
  return null;
}

export default function TopLoader() {
  const [phase, setPhase] = useState("hidden");
  useEffect(() => {
    let hide;
    const unsubscribe = subscribeLoading((count) => {
      clearTimeout(hide);
      if (count > 0) setPhase("loading");
      else {
        setPhase((current) => current === "hidden" ? current : "complete");
        hide = setTimeout(() => setPhase("hidden"), 300);
      }
    });
    return () => { clearTimeout(hide); unsubscribe(); };
  }, []);
  return <>
    <div className={`top-loader top-loader--${phase}`} aria-hidden="true"><span /></div>
    <Suspense fallback={null}><NavigationProgress /></Suspense>
  </>;
}
