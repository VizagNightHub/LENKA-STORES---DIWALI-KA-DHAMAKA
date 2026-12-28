"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  EyeOff,
  Laptop,
  Loader2,
  Maximize2,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Tablet,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { adminDb as db } from "@/lib/firebase";

type DeviceMode = "desktop" | "tablet" | "mobile";
type CheckStatus = "pass" | "warn" | "fail";

interface SiteErrorDoc {
  id: string;
  message?: string;
  source?: string;
  path?: string;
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

interface CategoryItem {
  name?: string;
  slug?: string;
  active?: boolean;
}

interface AuditCheck {
  label: string;
  status: CheckStatus;
  detail: string;
}

interface AuditReport {
  id?: string;
  testedAt: number;
  targetPath: string;
  score: number;
  loadTimeMs: number;
  checks: AuditCheck[];
}

interface PageEntry {
  label: string;
  path: string;
  hidden: boolean;
  kind: "core" | "category" | "custom";
}

const CORE_PAGES: PageEntry[] = [
  { label: "Home", path: "/", hidden: false, kind: "core" },
  { label: "Cart", path: "/cart", hidden: false, kind: "core" },
  { label: "Checkout", path: "/checkout", hidden: false, kind: "core" },
  { label: "Track Order", path: "/track-order", hidden: false, kind: "core" },
  { label: "Orders", path: "/orders", hidden: false, kind: "core" },
];

const VIEWPORTS: Record<
  DeviceMode,
  { label: string; width: number; height: number }
> = {
  desktop: { label: "Desktop", width: 1280, height: 760 },
  tablet: { label: "Tablet", width: 768, height: 960 },
  mobile: { label: "Mobile", width: 390, height: 820 },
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
  const [customRoute, setCustomRoute] = useState("");
  const [categories, setCategories] = useState<Record<string, CategoryItem>>(
    {}
  );
  const [errors, setErrors] = useState<SiteErrorDoc[]>([]);
  const [visits, setVisits] = useState<SiteVisitDoc[]>([]);
  const [auditing, setAuditing] = useState(false);
  const [latestReport, setLatestReport] = useState<AuditReport | null>(null);
  const [stageWidth, setStageWidth] = useState(640);

  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateWidth = () => {
      if (el.clientWidth > 0) setStageWidth(el.clientWidth);
    };
    updateWidth();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [device]);

  useEffect(() => {
    const unsubCats = onSnapshot(
      doc(db, "stats", "categories"),
      (snap) => {
        if (snap.exists()) {
          const items = snap.data()?.items as
            | Record<string, CategoryItem>
            | undefined;
          if (items) setCategories(items);
        }
      },
      () => {}
    );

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

    const unsubAudits = onSnapshot(
      query(
        collection(db, "gani_audits"),
        orderBy("testedAt", "desc"),
        limit(1)
      ),
      (snap) => {
        if (!snap.empty) {
          const d = snap.docs[0];
          const data = d.data() as Partial<AuditReport>;
          if (Array.isArray(data.checks)) {
            setLatestReport({
              id: d.id,
              testedAt: Number(data.testedAt || Date.now()),
              targetPath: String(data.targetPath || "/"),
              score: Number(data.score ?? 100),
              loadTimeMs: Number(data.loadTimeMs ?? 0),
              checks: data.checks,
            });
          }
        }
      },
      () => {}
    );

    return () => {
      unsubCats();
      unsubErrors();
      unsubVisits();
      unsubAudits();
    };
  }, []);

  // Build dynamic page list from core routes + ALL Firestore categories (including hidden!)
  const allPages = useMemo<PageEntry[]>(() => {
    const dynamicCats: PageEntry[] = Object.entries(categories).map(
      ([key, cat]) => {
        const slug = String(cat.slug || key).trim();
        return {
          label: String(cat.name || key),
          path: `/category/${slug}`,
          hidden: cat.active === false,
          kind: "category" as const,
        };
      }
    );
    return [...CORE_PAGES, ...dynamicCats];
  }, [categories]);

  const activePageMeta = useMemo(
    () => allPages.find((p) => p.path === previewPath) || null,
    [allPages, previewPath]
  );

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

    const hiddenCats = Object.entries(categories).filter(
      ([, c]) => c.active === false
    ).length;

    return { visits1h, visits24h, mobileShare, openBugs, hiddenCats };
  }, [categories, errors, visits]);

  const runFullAudit = useCallback(async () => {
    setAuditing(true);
    const checks: AuditCheck[] = [];
    const start = performance.now();
    let httpOk = false;
    let httpStatus = 0;
    let loadTimeMs = 0;

    // 1. Live Route Reachability & Speed
    try {
      const res = await fetch(previewPath, { cache: "no-store" });
      loadTimeMs = Math.round(performance.now() - start);
      httpStatus = res.status;
      httpOk = res.ok;
      checks.push({
        label: `Route ${previewPath}`,
        status: !res.ok ? "fail" : loadTimeMs > 2500 ? "warn" : "pass",
        detail: res.ok
          ? `HTTP ${res.status} · Loaded in ${loadTimeMs}ms`
          : `HTTP ${res.status} — Route returned an error or does not exist`,
      });
    } catch {
      loadTimeMs = Math.round(performance.now() - start);
      checks.push({
        label: `Route ${previewPath}`,
        status: "fail",
        detail: "Network fetch failed — page unreachable",
      });
    }

    // 2. HTTPS / Security Check
    const isHttps =
      typeof window !== "undefined" && window.location.protocol === "https:";
    checks.push({
      label: "SSL / HTTPS Security",
      status: isHttps ? "pass" : "warn",
      detail: isHttps
        ? "Secure HTTPS connection active"
        : "Running without HTTPS",
    });

    // 3. Frontend Bugs & Crashes
    checks.push({
      label: "JS Crash & Error Radar",
      status: stats.openBugs === 0 ? "pass" : stats.openBugs <= 2 ? "warn" : "fail",
      detail:
        stats.openBugs === 0
          ? "0 unresolved frontend errors"
          : `${stats.openBugs} open error(s) found — review below`,
    });

    // 4. Category Visibility
    checks.push({
      label: "Category Visibility",
      status: stats.hiddenCats === 0 ? "pass" : "warn",
      detail:
        stats.hiddenCats === 0
          ? `All ${Object.keys(categories).length || 0} categories live on storefront`
          : `${stats.hiddenCats} category(s) currently HIDDEN from shoppers`,
    });

    // 5. Traffic Health
    checks.push({
      label: "Visitor Tracking Ping",
      status: stats.visits24h > 0 ? "pass" : "warn",
      detail:
        stats.visits24h > 0
          ? `${stats.visits1h} visits (1h) · ${stats.visits24h} visits (24h) · ${stats.mobileShare}% mobile`
          : "No visits logged in last 24h yet (tracker records on storefront visits)",
    });

    // 6. Storefront Performance Score
    checks.push({
      label: "Page Response Speed",
      status:
        !httpOk
          ? "fail"
          : loadTimeMs <= 1200
            ? "pass"
            : loadTimeMs <= 2500
              ? "warn"
              : "fail",
      detail: !httpOk
        ? `Unable to benchmark (HTTP ${httpStatus || "err"})`
        : `${loadTimeMs}ms TTFB/HTML response`,
    });

    // Compute score
    let score = 0;
    for (let i = 0; i < checks.length; i++) {
      if (checks[i].status === "pass") score += 100;
      else if (checks[i].status === "warn") score += 65;
    }
    const finalScore = Math.round(score / Math.max(checks.length, 1));

    const report: AuditReport = {
      testedAt: Date.now(),
      targetPath: previewPath,
      score: finalScore,
      loadTimeMs,
      checks,
    };

    setLatestReport(report);
    setAuditing(false);

    try {
      await addDoc(collection(db, "gani_audits"), {
        ...report,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Ignore rules error
    }
  }, [categories, previewPath, stats]);

  const vp = VIEWPORTS[device];
  const scale = useMemo(() => {
    const avail = Math.max(220, stageWidth - 8);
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
      // Ignore
    }
  };

  const removeError = async (id: string) => {
    try {
      await deleteDoc(doc(db, "site_errors", id));
    } catch {
      // Ignore
    }
  };

  const applyCustomRoute = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customRoute.trim();
    if (!cleaned) return;
    setPreviewPath(cleaned.startsWith("/") ? cleaned : `/${cleaned}`);
  };

  const iframeSrc = `${previewPath}${previewPath.includes("?") ? "&" : "?"}_r=${refreshKey}`;

  return (
    <div className="space-y-4">
      {/* Compact Top KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] px-4 py-3">
          <p className="text-[11px] text-[var(--admin-muted)]">Last 1 Hour</p>
          <p className="text-xl font-bold text-[var(--admin-text)]">
            {stats.visits1h}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] px-4 py-3">
          <p className="text-[11px] text-[var(--admin-muted)]">Last 24 Hours</p>
          <p className="text-xl font-bold text-[var(--admin-text)]">
            {stats.visits24h}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] px-4 py-3">
          <p className="text-[11px] text-[var(--admin-muted)]">Mobile Share</p>
          <p className="text-xl font-bold text-[var(--admin-text)]">
            {stats.mobileShare}%
          </p>
        </div>
        <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] px-4 py-3">
          <p className="text-[11px] text-[var(--admin-muted)]">
            Open Bugs / Hidden
          </p>
          <p className="text-xl font-bold text-[var(--admin-text)]">
            <span className={stats.openBugs > 0 ? "text-rose-500" : "text-emerald-500"}>
              {stats.openBugs}
            </span>
            <span className="mx-1.5 text-sm text-[var(--admin-muted)]">/</span>
            <span className={stats.hiddenCats > 0 ? "text-amber-500" : "text-[var(--admin-muted)]"}>
              {stats.hiddenCats}
            </span>
          </p>
        </div>
      </div>

      {/* Main Tight 2-Column Split: Preview (Left) + GANI Audit Reports (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT: Tight Preview Frame (ZERO wasted side margins) */}
        <div className="xl:col-span-8 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-border)] px-3 py-2.5">
            {/* Dynamic Page Selector with Hidden Badges */}
            <div className="flex flex-wrap items-center gap-1.5">
              {allPages.map((pg) => {
                const active = previewPath === pg.path;
                return (
                  <button
                    key={pg.path}
                    type="button"
                    onClick={() => setPreviewPath(pg.path)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                      active
                        ? "border-[var(--admin-accent)] bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                        : pg.hidden
                          ? "border-amber-500/40 bg-amber-500/10 text-amber-500 hover:bg-amber-500/20"
                          : "border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-text)] hover:opacity-85"
                    }`}
                  >
                    {pg.hidden && <EyeOff className="h-3 w-3 shrink-0" />}
                    <span>{pg.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Device Switcher & Actions */}
            <div className="flex items-center gap-1.5">
              <div className="inline-flex rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-0.5">
                <button
                  type="button"
                  onClick={() => setDevice("desktop")}
                  title="Desktop"
                  className={`rounded-md p-1.5 transition ${
                    device === "desktop"
                      ? "bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                      : "text-[var(--admin-muted)]"
                  }`}
                >
                  <Laptop className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDevice("tablet")}
                  title="Tablet"
                  className={`rounded-md p-1.5 transition ${
                    device === "tablet"
                      ? "bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                      : "text-[var(--admin-muted)]"
                  }`}
                >
                  <Tablet className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDevice("mobile")}
                  title="Mobile"
                  className={`rounded-md p-1.5 transition ${
                    device === "mobile"
                      ? "bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                      : "text-[var(--admin-muted)]"
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setRefreshKey((k) => k + 1)}
                title="Reload"
                className="rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-1.5 text-[var(--admin-text)]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setFullscreen(true)}
                title="Fullscreen"
                className="rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-1.5 text-[var(--admin-text)]"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
              <a
                href={previewPath}
                target="_blank"
                rel="noreferrer"
                title="Open in new tab"
                className="rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-1.5 text-[var(--admin-text)]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {/* Custom route quick bar */}
          <form
            onSubmit={applyCustomRoute}
            className="flex items-center gap-2 border-b border-[var(--admin-border)] bg-[var(--admin-surface-2)]/50 px-3 py-1.5"
          >
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--admin-muted)] shrink-0">
              Route
            </span>
            <input
              type="text"
              value={customRoute}
              onChange={(e) => setCustomRoute(e.target.value)}
              placeholder={previewPath}
              className="flex-1 min-w-0 bg-transparent text-[11px] text-[var(--admin-text)] placeholder:text-[var(--admin-muted)] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded border border-[var(--admin-border)] bg-[var(--admin-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--admin-text)]"
            >
              Go
            </button>
          </form>

          {/* Hidden Category Alert */}
          {activePageMeta?.hidden && (
            <div className="flex items-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-500">
              <EyeOff className="h-3.5 w-3.5 shrink-0" />
              <span>
                This category page is currently <strong>HIDDEN</strong> from
                customers on the live storefront.
              </span>
            </div>
          )}

          {/* Tight Scaled Frame */}
          <div
            ref={stageRef}
            className="flex justify-center bg-[#0c0e12] p-1 overflow-hidden"
          >
            <div
              className="relative overflow-hidden bg-[#101316]"
              style={{ width: scaledWidth, height: scaledHeight }}
            >
              <iframe
                key={`${previewPath}-${refreshKey}`}
                src={iframeSrc}
                title={`Preview ${previewPath}`}
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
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

        {/* RIGHT: GANI Live Test Reports & Point-by-Point Audit */}
        <div className="xl:col-span-4 space-y-4">
          <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--admin-border)] px-4 py-3">
              <div>
                <h3 className="text-sm font-bold text-[var(--admin-text)]">
                  GANI Test Reports
                </h3>
                <p className="text-[10px] text-[var(--admin-muted)] inline-flex items-center gap-1 mt-0.5">
                  <Clock className="h-3 w-3" />
                  {latestReport
                    ? `Last tested: ${new Date(latestReport.testedAt).toLocaleString("en-IN")}`
                    : "Not tested yet"}
                </p>
              </div>
              <button
                type="button"
                disabled={auditing}
                onClick={runFullAudit}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--admin-accent)] px-3 py-1.5 text-[11px] font-semibold text-[var(--admin-accent-text)] disabled:opacity-50"
              >
                {auditing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                {auditing ? "Testing..." : "Run Audit"}
              </button>
            </div>

            <div className="p-3.5 space-y-3">
              {latestReport ? (
                <>
                  <div className="flex items-center justify-between rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[var(--admin-muted)]">
                        Health Score · {latestReport.targetPath}
                      </p>
                      <p className="text-xl font-bold text-[var(--admin-text)]">
                        {latestReport.score}%
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        latestReport.score >= 85
                          ? "bg-emerald-500/15 text-emerald-500"
                          : latestReport.score >= 60
                            ? "bg-amber-500/15 text-amber-500"
                            : "bg-rose-500/15 text-rose-500"
                      }`}
                    >
                      {latestReport.score >= 85
                        ? "HEALTHY"
                        : latestReport.score >= 60
                          ? "ATTENTION"
                          : "CRITICAL"}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {latestReport.checks.map((chk, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)]/60 p-2.5"
                      >
                        {chk.status === "pass" ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                        ) : chk.status === "warn" ? (
                          <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-[var(--admin-text)]">
                            {chk.label}
                          </p>
                          <p className="text-[10px] text-[var(--admin-muted)] leading-snug">
                            {chk.detail}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="py-4 text-center text-xs text-[var(--admin-muted)]">
                  Click <strong>Run Audit</strong> to test route reachability,
                  SSL, response speed, hidden categories, traffic & bugs.
                </p>
              )}
            </div>
          </div>

          {/* Frontend Bug & Crash Radar */}
          <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--admin-border)] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[var(--admin-success-text)]" />
                <h3 className="text-xs font-bold text-[var(--admin-text)]">
                  Bug & Crash Radar
                </h3>
              </div>
              <span className="text-[10px] text-[var(--admin-muted)]">
                {stats.openBugs} open
              </span>
            </div>
            <div className="p-3 space-y-2 max-h-[260px] overflow-y-auto">
              {errors.length === 0 ? (
                <p className="py-3 text-center text-[11px] text-[var(--admin-muted)]">
                  No frontend errors or crashes reported.
                </p>
              ) : (
                errors.slice(0, 15).map((err) => {
                  const isResolved =
                    err.resolved === true || err.status === "resolved";
                  return (
                    <div
                      key={err.id}
                      className={`rounded-xl border p-2.5 space-y-1.5 ${
                        isResolved
                          ? "border-[var(--admin-border)] bg-[var(--admin-surface-2)] opacity-60"
                          : "border-rose-500/30 bg-rose-500/5"
                      }`}
                    >
                      <p className="text-[11px] font-semibold text-[var(--admin-text)] break-words">
                        {err.message || "Unknown frontend error"}
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-[var(--admin-muted)] truncate">
                          {err.path || "/"}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleResolve(err)}
                            className="rounded border border-[var(--admin-border)] bg-[var(--admin-surface)] px-1.5 py-0.5 text-[10px]"
                          >
                            {isResolved ? (
                              <RotateCcw className="h-3 w-3" />
                            ) : (
                              "Resolve"
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeError(err.id)}
                            className="rounded border border-[var(--admin-border)] bg-[var(--admin-surface)] p-0.5 text-[var(--admin-muted)] hover:text-rose-500"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen Preview Modal */}
      {fullscreen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/95">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3 text-slate-100">
            <span className="text-xs font-bold">
              Live Storefront · {previewPath}
            </span>
            <button
              type="button"
              onClick={() => setFullscreen(false)}
              className="rounded-lg border border-slate-700 p-1.5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <iframe
            src={iframeSrc}
            title="Live Fullscreen"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
            className="flex-1 w-full border-0 bg-[#101316]"
          />
        </div>
      )}
    </div>
  );
}
