"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Laptop,
  Maximize2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Tablet,
  Trash2,
  X,
} from "lucide-react";
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  updateDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

type DeviceMode = "desktop" | "tablet" | "mobile";

interface SiteErrorDoc {
  id: string;
  message?: string;
  source?: string;
  path?: string;
  device?: string;
  resolved?: boolean;
  status?: string;
  createdAt?: unknown;
  timestamp?: unknown;
}

interface SiteVisitDoc {
  id: string;
  device?: string;
  isMobile?: boolean;
  path?: string;
  createdAt?: unknown;
  timestamp?: unknown;
}

const VIEWPORTS: Record<
  DeviceMode,
  { label: string; width: number; height: number }
> = {
  desktop: { label: "Desktop 1440×900", width: 1440, height: 900 },
  tablet: { label: "Tablet 768×1024", width: 768, height: 1024 },
  mobile: { label: "Mobile 390×844", width: 390, height: 844 },
};

function toMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === "number") return val;
  if (typeof val === "string") {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof val === "object" && val !== null) {
    const obj = val as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === "function") return obj.toMillis();
    if (typeof obj.seconds === "number") return obj.seconds * 1000;
  }
  return 0;
}

export function LiveSiteMonitor() {
  const [device, setDevice] = useState<DeviceMode>("desktop");
  const [refreshKey, setRefreshKey] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [previewPath, setPreviewPath] = useState("/");
  const [errors, setErrors] = useState<SiteErrorDoc[]>([]);
  const [visits, setVisits] = useState<SiteVisitDoc[]>([]);
  const [stageWidth, setStageWidth] = useState(960);

  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) setStageWidth(w);
    };
    updateWidth();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [device]);

  useEffect(() => {
    const unsubErrors = onSnapshot(
      collection(db, "site_errors"),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SiteErrorDoc, "id">),
        }));
        list.sort(
          (a, b) =>
            toMs(b.createdAt ?? b.timestamp) - toMs(a.createdAt ?? a.timestamp)
        );
        setErrors(list);
      },
      () => setErrors([])
    );

    const unsubVisits = onSnapshot(
      collection(db, "site_visits"),
      (snap) => {
        setVisits(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SiteVisitDoc, "id">),
          }))
        );
      },
      () => setVisits([])
    );

    return () => {
      unsubErrors();
      unsubVisits();
    };
  }, []);

  const stats = useMemo(() => {
    const now = Date.now();
    const oneHourAgo = now - 3600000;
    const dayAgo = now - 86400000;
    let visits1h = 0;
    let visits24h = 0;
    let mobile24h = 0;

    for (let i = 0; i < visits.length; i++) {
      const v = visits[i];
      const ms = toMs(v.createdAt ?? v.timestamp);
      if (ms >= oneHourAgo) visits1h++;
      if (ms >= dayAgo) {
        visits24h++;
        if (v.isMobile || /mobile/i.test(String(v.device || ""))) {
          mobile24h++;
        }
      }
    }

    const openBugs = errors.filter(
      (e) => e.resolved !== true && e.status !== "resolved"
    ).length;

    const mobileShare =
      visits24h > 0 ? Math.round((mobile24h / visits24h) * 100) : 0;

    return { visits1h, visits24h, mobileShare, openBugs };
  }, [errors, visits]);

  const vp = VIEWPORTS[device];
  const scale = useMemo(() => {
    const avail = Math.max(240, stageWidth - 24);
    return Math.min(1, avail / vp.width);
  }, [stageWidth, vp.width]);

  const scaledWidth = Math.round(vp.width * scale);
  const scaledHeight = Math.round(vp.height * scale);

  const toggleResolve = async (item: SiteErrorDoc) => {
    const nextResolved = !(item.resolved === true || item.status === "resolved");
    try {
      await updateDoc(doc(db, "site_errors", item.id), {
        resolved: nextResolved,
        status: nextResolved ? "resolved" : "open",
      });
    } catch {
      // Ignore permission errors
    }
  };

  const removeError = async (id: string) => {
    try {
      await deleteDoc(doc(db, "site_errors", id));
    } catch {
      // Ignore permission errors
    }
  };

  const iframeSrc = `${previewPath}${previewPath.includes("?") ? "&" : "?"}_r=${refreshKey}`;

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4">
          <p className="text-[11px] font-medium text-[var(--admin-muted)]">
            Last 1 Hour Visits
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--admin-text)]">
            {stats.visits1h}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4">
          <p className="text-[11px] font-medium text-[var(--admin-muted)]">
            Last 24 Hours Visits
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--admin-text)]">
            {stats.visits24h}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4">
          <p className="text-[11px] font-medium text-[var(--admin-muted)]">
            Mobile Share (24h)
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--admin-text)]">
            {stats.mobileShare}%
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4">
          <p className="text-[11px] font-medium text-[var(--admin-muted)]">
            Open Frontend Bugs
          </p>
          <p
            className={`mt-1 text-2xl font-bold ${
              stats.openBugs > 0
                ? "text-rose-500"
                : "text-[var(--admin-success-text)]"
            }`}
          >
            {stats.openBugs}
          </p>
        </div>
      </div>

      {/* Live Scaled Storefront Preview */}
      <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--admin-border)] px-4 py-3">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[var(--admin-text)]">
              Live Storefront Preview
            </h3>
            <p className="text-[11px] text-[var(--admin-muted)]">
              Real {vp.label} scaled to {Math.round(scale * 100)}% — full page,
              no cropping
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Route Selector */}
            <select
              value={previewPath}
              onChange={(e) => setPreviewPath(e.target.value)}
              className="rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--admin-text)] focus:outline-none"
            >
              <option value="/">Home (/)</option>
              <option value="/shop">Shop (/shop)</option>
              <option value="/cart">Cart (/cart)</option>
            </select>

            {/* Device Switcher */}
            <div className="inline-flex rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-0.5">
              <button
                type="button"
                onClick={() => setDevice("desktop")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  device === "desktop"
                    ? "bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                    : "text-[var(--admin-muted)] hover:text-[var(--admin-text)]"
                }`}
              >
                <Laptop className="h-3.5 w-3.5" />
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setDevice("tablet")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  device === "tablet"
                    ? "bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                    : "text-[var(--admin-muted)] hover:text-[var(--admin-text)]"
                }`}
              >
                <Tablet className="h-3.5 w-3.5" />
                Tablet
              </button>
              <button
                type="button"
                onClick={() => setDevice("mobile")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  device === "mobile"
                    ? "bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                    : "text-[var(--admin-muted)] hover:text-[var(--admin-text)]"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                Mobile
              </button>
            </div>

            <button
              type="button"
              onClick={() => setRefreshKey((k) => k + 1)}
              title="Reload preview"
              className="rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-1.5 text-[var(--admin-text)] hover:opacity-80"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              title="Fullscreen preview"
              className="rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-1.5 text-[var(--admin-text)] hover:opacity-80"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <a
              href={previewPath}
              target="_blank"
              rel="noreferrer"
              title="Open live site in new tab"
              className="rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-1.5 text-[var(--admin-text)] hover:opacity-80"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        {/* Exact Aspect-Ratio Scaled Stage */}
        <div
          ref={stageRef}
          className="flex justify-center bg-[var(--admin-surface-2)] p-4 overflow-x-auto"
        >
          <div
            className={`relative overflow-hidden bg-[#101316] border border-[var(--admin-border-strong)] shadow-xl ${
              device === "mobile"
                ? "rounded-[28px]"
                : device === "tablet"
                  ? "rounded-[20px]"
                  : "rounded-xl"
            }`}
            style={{ width: scaledWidth, height: scaledHeight }}
          >
            <iframe
              key={`${device}-${previewPath}-${refreshKey}`}
              src={iframeSrc}
              title={`Live Storefront ${device}`}
              className="origin-top-left border-0"
              style={{
                width: vp.width,
                height: vp.height,
                transform: `scale(${scale})`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Frontend Bug & Crash Radar */}
      <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--admin-border)] px-4 py-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--admin-success-text)]" />
            <h3 className="text-sm font-bold text-[var(--admin-text)]">
              Frontend Bug & Crash Radar
            </h3>
          </div>
          <span className="text-[11px] font-medium text-[var(--admin-muted)]">
            {stats.openBugs === 0
              ? "All systems healthy"
              : `${stats.openBugs} open issue(s)`}
          </span>
        </div>

        <div className="p-4">
          {errors.length === 0 ? (
            <p className="py-4 text-center text-xs text-[var(--admin-muted)]">
              No frontend errors or crashes reported.
            </p>
          ) : (
            <div className="space-y-2.5">
              {errors.slice(0, 25).map((err) => {
                const isResolved =
                  err.resolved === true || err.status === "resolved";
                const ms = toMs(err.createdAt ?? err.timestamp);
                return (
                  <div
                    key={err.id}
                    className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border p-3 ${
                      isResolved
                        ? "border-[var(--admin-border)] bg-[var(--admin-surface-2)] opacity-65"
                        : "border-rose-500/30 bg-rose-500/5"
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-semibold text-[var(--admin-text)] break-words">
                        {err.message || "Unknown frontend error"}
                      </p>
                      <p className="text-[11px] text-[var(--admin-muted)]">
                        {err.path || "/"} · {err.source || "runtime"}
                        {ms > 0
                          ? ` · ${new Date(ms).toLocaleString("en-IN")}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleResolve(err)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--admin-text)] hover:opacity-80"
                      >
                        {isResolved ? (
                          <>
                            <RotateCcw className="h-3 w-3" /> Reopen
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                            Resolve
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeError(err.id)}
                        title="Delete error log"
                        className="rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] p-1 text-[var(--admin-muted)] hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Live Site Modal */}
      {fullscreen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/95">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3 text-slate-100">
            <span className="text-xs font-bold tracking-wider">
              Live Storefront · {previewPath}
            </span>
            <button
              type="button"
              onClick={() => setFullscreen(false)}
              className="rounded-lg border border-slate-700 p-1.5 text-slate-200 hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <iframe
            src={iframeSrc}
            title="Live Storefront Fullscreen"
            className="flex-1 w-full border-0 bg-[#101316]"
          />
        </div>
      )}
    </div>
  );
}
