"use client";

import React, { useEffect, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
} from "firebase/firestore";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Monitor,
  RefreshCw,
  Smartphone,
  Trash2,
} from "lucide-react";
import { db } from "@/lib/firebase";

interface SiteErrorDoc {
  id: string;
  message?: string;
  source?: string;
  path?: string;
  device?: string;
  resolved?: boolean;
  ts?: number;
}

interface SiteVisitDoc {
  id: string;
  ts?: number;
  device?: string;
  path?: string;
}

export function LiveSiteMonitor() {
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">(
    "desktop"
  );
  const [iframeKey, setIframeKey] = useState(0);
  const [errors, setErrors] = useState<SiteErrorDoc[]>([]);
  const [visits, setVisits] = useState<SiteVisitDoc[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const unsubErrors = onSnapshot(
      query(collection(db, "site_errors"), orderBy("ts", "desc"), limit(50)),
      (snap) => {
        setErrors(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SiteErrorDoc, "id">),
          }))
        );
      }
    );

    const unsubVisits = onSnapshot(
      query(collection(db, "site_visits"), orderBy("ts", "desc"), limit(400)),
      (snap) => {
        setVisits(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SiteVisitDoc, "id">),
          }))
        );
      }
    );

    return () => {
      unsubErrors();
      unsubVisits();
    };
  }, []);

  const last1h = visits.filter((v) => nowMs - (v.ts || 0) <= 3600000).length;
  const last24h = visits.filter(
    (v) => nowMs - (v.ts || 0) <= 24 * 3600000
  ).length;
  const mobile24h = visits.filter(
    (v) => nowMs - (v.ts || 0) <= 24 * 3600000 && v.device === "Mobile"
  ).length;
  const openErrors = errors.filter((e) => !e.resolved);

  const toggleResolve = async (err: SiteErrorDoc) => {
    await updateDoc(doc(db, "site_errors", err.id), {
      resolved: !err.resolved,
    });
  };

  const removeError = async (id: string) => {
    await deleteDoc(doc(db, "site_errors", id));
  };

  return (
    <div className="space-y-6">
      {/* Traffic & Health KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4">
          <p className="text-[11px] font-medium text-[var(--admin-muted)]">
            Last 1 Hour Visits
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--admin-text)]">
            {last1h}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4">
          <p className="text-[11px] font-medium text-[var(--admin-muted)]">
            Last 24 Hours Visits
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--admin-text)]">
            {last24h}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4">
          <p className="text-[11px] font-medium text-[var(--admin-muted)]">
            Mobile Share (24h)
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--admin-text)]">
            {last24h > 0 ? Math.round((mobile24h / last24h) * 100) : 0}%
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4">
          <p className="text-[11px] font-medium text-[var(--admin-muted)]">
            Open Frontend Bugs
          </p>
          <p
            className={`mt-1 text-2xl font-bold ${
              openErrors.length > 0
                ? "text-[var(--admin-danger-text)]"
                : "text-[var(--admin-success-text)]"
            }`}
          >
            {openErrors.length}
          </p>
        </div>
      </div>

      {/* Live Storefront Preview */}
      <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-border)] px-4 py-3">
          <div>
            <h3 className="text-sm font-bold text-[var(--admin-text)]">
              Live Storefront Preview
            </h3>
            <p className="text-[11px] text-[var(--admin-muted)]">
              Changes to categories, ads, or products appear live here
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPreviewMode("desktop")}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                previewMode === "desktop"
                  ? "bg-[var(--admin-accent)] text-[var(--admin-accent-text)] border-transparent"
                  : "border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-text)]"
              }`}
            >
              <Monitor className="h-3.5 w-3.5" /> Desktop
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode("mobile")}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                previewMode === "mobile"
                  ? "bg-[var(--admin-accent)] text-[var(--admin-accent-text)] border-transparent"
                  : "border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-text)]"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" /> Mobile
            </button>
            <button
              type="button"
              onClick={() => setIframeKey((k) => k + 1)}
              title="Reload Preview"
              className="rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-1.5 text-[var(--admin-text)] hover:opacity-80"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <a
              href="/"
              target="_blank"
              rel="noreferrer"
              title="Open Live Site"
              className="rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-1.5 text-[var(--admin-text)] hover:opacity-80"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        <div className="flex justify-center bg-[var(--admin-surface-2)] p-4">
          <iframe
            key={iframeKey}
            src="/"
            title="LENKA STORES Live Preview"
            className={`h-[520px] rounded-xl border border-[var(--admin-border)] bg-white shadow-sm transition-all duration-300 ${
              previewMode === "mobile" ? "w-[390px] max-w-full" : "w-full"
            }`}
          />
        </div>
      </div>

      {/* Automatic Frontend Bug & Crash Radar */}
      <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--admin-border)] px-4 py-3">
          <div className="flex items-center gap-2">
            {openErrors.length > 0 ? (
              <AlertTriangle className="h-4 w-4 text-[var(--admin-danger-text)]" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-[var(--admin-success-text)]" />
            )}
            <h3 className="text-sm font-bold text-[var(--admin-text)]">
              Frontend Bug & Crash Radar
            </h3>
          </div>
          <span className="text-[11px] font-medium text-[var(--admin-muted)]">
            {openErrors.length === 0
              ? "All systems healthy"
              : `${openErrors.length} active issue(s)`}
          </span>
        </div>

        {errors.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--admin-muted)]">
            No frontend errors or crashes reported.
          </div>
        ) : (
          <div className="divide-y divide-[var(--admin-border)]">
            {errors.map((err) => (
              <div
                key={err.id}
                className="flex items-start justify-between gap-3 px-4 py-3 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p
                    className={`font-semibold break-words ${
                      err.resolved
                        ? "line-through text-[var(--admin-muted)]"
                        : "text-[var(--admin-text)]"
                    }`}
                  >
                    {err.message}
                  </p>
                  <p className="text-[11px] text-[var(--admin-muted)]">
                    Page: {err.path || "/"} · {err.device || "Unknown"} ·{" "}
                    {err.ts ? new Date(err.ts).toLocaleString("en-IN") : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleResolve(err)}
                    className="rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-1 text-[10.5px] font-semibold text-[var(--admin-text)] hover:opacity-80"
                  >
                    {err.resolved ? "Reopen" : "Resolve"}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeError(err.id)}
                    className="rounded-lg border border-[var(--admin-border)] p-1 text-[var(--admin-danger-text)] hover:bg-[var(--admin-danger-bg)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
