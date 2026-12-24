"use client";

import { useEffect } from "react";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { usePathname } from "next/navigation";
import { db } from "@/lib/firebase";

export function SiteHealthTracker() {
  const pathname = usePathname();

  // Global frontend crash / error radar
  useEffect(() => {
    const logError = (message: string, source: string) => {
      try {
        if (!message) return;
        if (pathname && pathname.startsWith("/lenka-ops-d27")) return;
        addDoc(collection(db, "site_errors"), {
          message: message.slice(0, 400),
          path: pathname || "/",
          source,
          timestamp: serverTimestamp(),
        }).catch(() => {});
      } catch {}
    };

    const onError = (event: ErrorEvent) => {
      logError(event.message || "Unhandled JS error", event.filename || "window");
    };

    const onRejection = (event: PromiseRejectionEvent) => {
      const reason =
        event.reason instanceof Error
          ? event.reason.message
          : String(event.reason || "Unhandled promise rejection");
      logError(reason, "promise");
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, [pathname]);

  // Silent Web Vitals (TTFB & LCP) logger for storefront pages
  useEffect(() => {
    if (!pathname || pathname.startsWith("/lenka-ops-d27")) return;
    if (typeof window === "undefined") return;

    let sent = false;
    let lcpMs = 0;

    const sendVitals = () => {
      if (sent) return;
      sent = true;
      try {
        const navEntries = performance.getEntriesByType(
          "navigation"
        ) as PerformanceNavigationTiming[];
        const ttfbMs =
          navEntries && navEntries[0]
            ? Math.round(navEntries[0].responseStart)
            : 0;
        if (ttfbMs <= 0 && lcpMs <= 0) return;

        addDoc(collection(db, "site_vitals"), {
          path: pathname,
          ttfbMs,
          lcpMs: Math.round(lcpMs),
          device: window.innerWidth < 768 ? "mobile" : "desktop",
          createdAt: serverTimestamp(),
        }).catch(() => {});
      } catch {}
    };

    let po: PerformanceObserver | null = null;
    try {
      po = new PerformanceObserver((entryList) => {
        const entries = entryList.getEntries();
        const last = entries[entries.length - 1];
        if (last) lcpMs = last.startTime;
      });
      po.observe({ type: "largest-contentful-paint", buffered: true });
    } catch {}

    const timer = window.setTimeout(sendVitals, 4500);
    window.addEventListener("visibilitychange", sendVitals, { once: true });

    return () => {
      window.clearTimeout(timer);
      if (po) po.disconnect();
      window.removeEventListener("visibilitychange", sendVitals);
    };
  }, [pathname]);

  return null;
}
