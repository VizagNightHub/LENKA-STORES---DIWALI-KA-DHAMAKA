"use client";

import { useEffect } from "react";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";

const VISIT_KEY = "lenka_visit_ping_ts";

export function SiteHealthTracker() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const path = window.location.pathname || "/";
    // Skip logging admin dashboard itself
    if (path.startsWith("/lenka-ops-d27")) return;

    const device = window.innerWidth < 768 ? "Mobile" : "Desktop";

    // Log 1 lightweight visit ping per 30 mins per tab
    try {
      const last = Number(window.sessionStorage.getItem(VISIT_KEY) || 0);
      const now = Date.now();
      if (now - last > 30 * 60 * 1000) {
        window.sessionStorage.setItem(VISIT_KEY, String(now));
        addDoc(collection(db, "site_visits"), {
          path,
          device,
          ts: now,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
    } catch {
      // ignore storage errors
    }

    const reportedSet = new Set<string>();
    const logError = (message: string, source?: string) => {
      const cleanMsg = String(message || "Unknown error").slice(0, 260);
      if (/ResizeObserver loop/i.test(cleanMsg)) return;
      const key = `${path}:${cleanMsg}`;
      if (reportedSet.has(key)) return;
      reportedSet.add(key);

      addDoc(collection(db, "site_errors"), {
        message: cleanMsg,
        source: String(source || "").slice(0, 160),
        path: window.location.pathname || "/",
        device,
        resolved: false,
        ts: Date.now(),
        createdAt: serverTimestamp(),
      }).catch(() => {});
    };

    const onWindowError = (event: ErrorEvent) => {
      logError(event.message, `${event.filename || ""}:${event.lineno || 0}`);
    };

    const onRejection = (event: PromiseRejectionEvent) => {
      const reason =
        event.reason instanceof Error
          ? event.reason.message
          : String(event.reason || "Unhandled promise rejection");
      logError(reason, "Promise");
    };

    window.addEventListener("error", onWindowError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onWindowError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}
