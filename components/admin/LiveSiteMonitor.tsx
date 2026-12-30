"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  ExternalLink,
  EyeOff,
  Globe,
  Info,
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
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { adminDb } from "@/lib/firebase";

type DeviceMode = "desktop" | "tablet" | "mobile";
type CheckStatus = "pass" | "warn" | "fail" | "info";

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

interface GroupedError {
  key: string;
  message: string;
  path: string;
  source?: string;
  count: number;
  items: SiteErrorDoc[];
  isResolved: boolean;
  latestMs: number;
  hint: string | null;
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
  badge?: string;
}

interface RouteSmokeResult {
  path: string;
  status: number;
  ok: boolean;
  latencyMs: number;
  error?: string;
}

interface ServicePingResult {
  id: string;
  label: string;
  target: string;
  kind: "firestore" | "endpoint";
  status: number | null;
  latencyMs: number;
  state: "online" | "reachable" | "error";
  detail: string;
}

interface AuditReport {
  id?: string;
  testedAt: number;
  targetPath: string;
  score: number;
  loadTimeMs: number;
  checks: AuditCheck[];
  smokeResults?: RouteSmokeResult[];
  servicePings?: ServicePingResult[];
  preLaunchMode?: boolean;
}

interface PageEntry {
  label: string;
  path: string;
  hidden: boolean;
  kind: "core" | "category" | "custom";
}

const PRELAUNCH_KEY = "lenka_gani_prelaunch_mode";

const SMOKE_TEST_ROUTES = [
  "/",
  "/shop",
  "/category/mobile-accessories",
  "/checkout",
  "/track-order",
  "/help",
];

const SERVICE_PING_ENDPOINTS = [
  {
    id: "bank-webhook",
    label: "Bank Webhook",
    target: "/api/payments/bank-webhook",
  },
  {
    id: "mail-incoming",
    label: "Incoming Mail Webhook",
    target: "/api/mail/incoming",
  },
];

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

function getErrorHint(message: string): string | null {
  if (
    /(?:minified\s+)?react\s+error\s*#?(418|422|423|425)\b/i.test(message) ||
    /react\.dev\/errors\/(418|422|423|425)\b/i.test(message) ||
    /error-decoder\.html\?invariant=(418|422|423|425)\b/i.test(message)
  ) {
    return "Hydration mismatch: server HTML differed from browser render";
  }
  return null;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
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
  const [pingingServices, setPingingServices] = useState(false);
  const [latestReport, setLatestReport] = useState<AuditReport | null>(null);
  const [smokeResults, setSmokeResults] = useState<RouteSmokeResult[]>([]);
  const [servicePings, setServicePings] = useState<ServicePingResult[]>([]);
  const [preLaunchMode, setPreLaunchMode] = useState(true);
  const [copiedErrorKey, setCopiedErrorKey] = useState<string | null>(null);
  const [stageWidth, setStageWidth] = useState(640);

  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PRELAUNCH_KEY);
      if (saved === "false" || saved === "0") {
        setPreLaunchMode(false);
      } else {
        setPreLaunchMode(true);
      }
    } catch {
      setPreLaunchMode(true);
    }
  }, []);

  const togglePreLaunchMode = useCallback(() => {
    setPreLaunchMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(PRELAUNCH_KEY, String(next));
      } catch {
        // Ignore storage quota / private mode
      }
      return next;
    });
  }, []);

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
      doc(adminDb, "stats", "categories"),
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
      collection(adminDb, "site_errors"),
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
      collection(adminDb, "site_visits"),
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
        collection(adminDb, "gani_audits"),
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
              smokeResults: Array.isArray(data.smokeResults)
                ? data.smokeResults
                : undefined,
              servicePings: Array.isArray(data.servicePings)
                ? data.servicePings
                : undefined,
              preLaunchMode:
                typeof data.preLaunchMode === "boolean"
                  ? data.preLaunchMode
                  : undefined,
            });
            if (Array.isArray(data.smokeResults)) {
              setSmokeResults(data.smokeResults);
            }
            if (Array.isArray(data.servicePings)) {
              setServicePings(data.servicePings);
            }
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

  const groupedErrors = useMemo<GroupedError[]>(() => {
    const map = new Map<string, GroupedError>();

    for (let i = 0; i < errors.length; i++) {
      const err = errors[i];
      const msg = String(err.message || "Unknown frontend error").trim();
      const routePath = String(err.path || "/").trim();
      const key = `${msg}::${routePath}`;
      const ms = toMs(err.createdAt ?? err.timestamp);
      const itemResolved = err.resolved === true || err.status === "resolved";

      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        existing.items.push(err);
        if (!itemResolved) existing.isResolved = false;
        if (ms > existing.latestMs) existing.latestMs = ms;
        if (!existing.source && err.source) existing.source = err.source;
      } else {
        map.set(key, {
          key,
          message: msg,
          path: routePath,
          source: err.source,
          count: 1,
          items: [err],
          isResolved: itemResolved,
          latestMs: ms,
          hint: getErrorHint(msg),
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.isResolved !== b.isResolved) return a.isResolved ? 1 : -1;
      return b.latestMs - a.latestMs;
    });
  }, [errors]);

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

    const openGroups = groupedErrors.filter((g) => !g.isResolved).length;

    const mobileShare =
      visits24h > 0 ? Math.round((mobile24h / visits24h) * 100) : 0;

    const hiddenCats = Object.entries(categories).filter(
      ([, c]) => c.active === false
    ).length;

    return {
      visits1h,
      visits24h,
      mobileShare,
      openBugs,
      openGroups,
      hiddenCats,
    };
  }, [categories, errors, groupedErrors, visits]);

  const pingServices = useCallback(async (): Promise<ServicePingResult[]> => {
    setPingingServices(true);

    const fsPromise: Promise<ServicePingResult> = (async () => {
      const t0 = performance.now();
      try {
        await getDoc(doc(adminDb, "stats", "categories"));
        const latencyMs = Math.round(performance.now() - t0);
        return {
          id: "firestore",
          label: "Firestore (adminDb)",
          target: "stats/categories (read-only)",
          kind: "firestore",
          status: 200,
          latencyMs,
          state: "online",
          detail: `Read OK · ${latencyMs}ms`,
        };
      } catch (err) {
        const latencyMs = Math.round(performance.now() - t0);
        const msg =
          err instanceof Error ? err.message : "Read failed";
        return {
          id: "firestore",
          label: "Firestore (adminDb)",
          target: "stats/categories (read-only)",
          kind: "firestore",
          status: null,
          latencyMs,
          state: "error",
          detail: msg.slice(0, 80),
        };
      }
    })();

    const endpointPromises: Promise<ServicePingResult>[] =
      SERVICE_PING_ENDPOINTS.map(async (ep) => {
        const t0 = performance.now();
        try {
          const res = await fetch(ep.target, {
            method: "GET",
            cache: "no-store",
          });
          const latencyMs = Math.round(performance.now() - t0);
          const status = res.status;
          let state: ServicePingResult["state"] = "error";
          let detail = `HTTP ${status}`;

          if (res.ok) {
            state = "online";
            detail = `HTTP ${status} · Online`;
          } else if (status === 405) {
            state = "reachable";
            detail = "HTTP 405 · Reachable (POST-only)";
          } else if (status === 401 || status === 403) {
            state = "reachable";
            detail = `HTTP ${status} · Reachable (Auth-gated)`;
          } else {
            state = "error";
            detail = `HTTP ${status} · Unreachable or error`;
          }

          return {
            id: ep.id,
            label: ep.label,
            target: ep.target,
            kind: "endpoint" as const,
            status,
            latencyMs,
            state,
            detail,
          };
        } catch {
          const latencyMs = Math.round(performance.now() - t0);
          return {
            id: ep.id,
            label: ep.label,
            target: ep.target,
            kind: "endpoint" as const,
            status: 0,
            latencyMs,
            state: "error" as const,
            detail: "Network error — unreachable",
          };
        }
      });

    const results = await Promise.all([fsPromise, ...endpointPromises]);
    setServicePings(results);
    setPingingServices(false);
    return results;
  }, []);

  const runFullAudit = useCallback(async () => {
    setAuditing(true);
    const checks: AuditCheck[] = [];

    // 1. Multi-Page Smoke Test (parallel, no-store)
    const smokePromise: Promise<RouteSmokeResult[]> = Promise.all(
      SMOKE_TEST_ROUTES.map(async (routePath) => {
        const t0 = performance.now();
        try {
          const res = await fetch(routePath, { cache: "no-store" });
          const latencyMs = Math.round(performance.now() - t0);
          return {
            path: routePath,
            status: res.status,
            ok: res.ok,
            latencyMs,
          };
        } catch {
          const latencyMs = Math.round(performance.now() - t0);
          return {
            path: routePath,
            status: 0,
            ok: false,
            latencyMs,
            error: "Network error",
          };
        }
      })
    );

    const [smokeList, pingsList] = await Promise.all([
      smokePromise,
      pingServices(),
    ]);
    setSmokeResults(smokeList);

    const matchedPreview = smokeList.find((r) => r.path === previewPath);
    let httpOk = false;
    let httpStatus = 0;
    let loadTimeMs = 0;

    if (matchedPreview) {
      httpOk = matchedPreview.ok;
      httpStatus = matchedPreview.status;
      loadTimeMs = matchedPreview.latencyMs;
    } else {
      const start = performance.now();
      try {
        const res = await fetch(previewPath, { cache: "no-store" });
        loadTimeMs = Math.round(performance.now() - start);
        httpStatus = res.status;
        httpOk = res.ok;
      } catch {
        loadTimeMs = Math.round(performance.now() - start);
      }
    }

    checks.push({
      label: `Route ${previewPath}`,
      status: !httpOk ? "fail" : loadTimeMs > 2500 ? "warn" : "pass",
      detail: httpOk
        ? `HTTP ${httpStatus} · Loaded in ${loadTimeMs}ms`
        : httpStatus > 0
          ? `HTTP ${httpStatus} — Route returned an error or does not exist`
          : "Network fetch failed — page unreachable",
    });

    // Multi-Page Smoke Test summary check
    const passedRoutes = smokeList.filter((r) => r.ok).length;
    const failedRoutes = smokeList.filter((r) => !r.ok);
    checks.push({
      label: "Multi-Page Smoke Test",
      status:
        failedRoutes.length === 0
          ? "pass"
          : failedRoutes.length <= 2 && smokeList[0]?.ok
            ? "warn"
            : "fail",
      detail:
        failedRoutes.length === 0
          ? `All ${smokeList.length} routes responded 2xx OK`
          : `${passedRoutes}/${smokeList.length} OK · Failed: ${failedRoutes
              .map((r) => `${r.path} (${r.status || "ERR"})`)
              .join(", ")}`,
    });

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
      status:
        stats.openBugs === 0 ? "pass" : stats.openBugs <= 2 ? "warn" : "fail",
      detail:
        stats.openBugs === 0
          ? "0 unresolved frontend errors"
          : `${stats.openBugs} open error(s) in ${stats.openGroups} group(s) — review below`,
    });

    // 4. Category Visibility (intentional admin hiding is neutral INFO, zero penalty)
    checks.push({
      label: "Category Visibility",
      status: stats.hiddenCats === 0 ? "pass" : "info",
      badge: stats.hiddenCats === 0 ? undefined : "Hidden by Admin — intentional",
      detail:
        stats.hiddenCats === 0
          ? `All ${Object.keys(categories).length || 0} categories live on storefront`
          : `${stats.hiddenCats} category(s) hidden by Admin — intentional (no score penalty)`,
    });

    // 5. Traffic Health (Pre-Launch Mode shows neutral INFO with zero penalty)
    checks.push({
      label: "Visitor Tracking Ping",
      status:
        stats.visits24h > 0 ? "pass" : preLaunchMode ? "info" : "warn",
      badge:
        stats.visits24h === 0 && preLaunchMode ? "PRE-LAUNCH INFO" : undefined,
      detail:
        stats.visits24h > 0
          ? `${stats.visits1h} visits (1h) · ${stats.visits24h} visits (24h) · ${stats.mobileShare}% mobile`
          : preLaunchMode
            ? "No visits logged in last 24h (Pre-Launch Mode — no score penalty)"
            : "No visits logged in last 24h yet (tracker records on storefront visits)",
    });

    // 6. Storefront Performance Score
    checks.push({
      label: "Page Response Speed",
      status: !httpOk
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

    // Compute score — exclude neutral "info" checks so they impose ZERO penalty
    const scoredChecks = checks.filter((c) => c.status !== "info");
    let score = 0;
    for (let i = 0; i < scoredChecks.length; i++) {
      if (scoredChecks[i].status === "pass") score += 100;
      else if (scoredChecks[i].status === "warn") score += 65;
    }
    const finalScore =
      scoredChecks.length > 0 ? Math.round(score / scoredChecks.length) : 100;

    const report: AuditReport = {
      testedAt: Date.now(),
      targetPath: previewPath,
      score: finalScore,
      loadTimeMs,
      checks,
      smokeResults: smokeList,
      servicePings: pingsList,
      preLaunchMode,
    };

    setLatestReport(report);
    setAuditing(false);

    try {
      await addDoc(collection(adminDb, "gani_audits"), {
        ...report,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Ignore rules error
    }
  }, [categories, pingServices, preLaunchMode, previewPath, stats]);

  const vp = VIEWPORTS[device];
  const scale = useMemo(() => {
    const avail = Math.max(220, stageWidth - 8);
    return Math.min(1, avail / vp.width);
  }, [stageWidth, vp.width]);

  const scaledWidth = Math.round(vp.width * scale);
  const scaledHeight = Math.round(vp.height * scale);

  const toggleResolveGroup = async (group: GroupedError) => {
    const nextResolved = !group.isResolved;
    try {
      await Promise.all(
        group.items.map((item) =>
          updateDoc(doc(adminDb, "site_errors", item.id), {
            resolved: nextResolved,
            status: nextResolved ? "resolved" : "open",
          })
        )
      );
    } catch {
      // Ignore
    }
  };

  const removeErrorGroup = async (group: GroupedError) => {
    try {
      await Promise.all(
        group.items.map((item) => deleteDoc(doc(adminDb, "site_errors", item.id)))
      );
    } catch {
      // Ignore
    }
  };

  const copyErrorCard = async (group: GroupedError) => {
    const lines = [
      `Error: ${group.message}`,
      `Route: ${group.path}`,
      `Count: ×${group.count}`,
    ];
    if (group.source) lines.push(`Source: ${group.source}`);
    if (group.hint) lines.push(`Hint: ${group.hint}`);
    const ok = await copyTextToClipboard(lines.join("\n"));
    if (ok) {
      setCopiedErrorKey(group.key);
      window.setTimeout(() => {
        setCopiedErrorKey((prev) => (prev === group.key ? null : prev));
      }, 1800);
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
          <p className="text-xl font-bold tabular-nums text-[var(--admin-text)]">
            {stats.visits1h}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] px-4 py-3">
          <p className="text-[11px] text-[var(--admin-muted)]">Last 24 Hours</p>
          <p className="text-xl font-bold tabular-nums text-[var(--admin-text)]">
            {stats.visits24h}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] px-4 py-3">
          <p className="text-[11px] text-[var(--admin-muted)]">Mobile Share</p>
          <p className="text-xl font-bold tabular-nums text-[var(--admin-text)]">
            {stats.mobileShare}%
          </p>
        </div>
        <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] px-4 py-3">
          <p className="text-[11px] text-[var(--admin-muted)]">
            Open Bugs / Hidden
          </p>
          <p className="text-xl font-bold tabular-nums text-[var(--admin-text)]">
            <span className={stats.openBugs > 0 ? "text-[#DC2626]" : "text-[#16A34A]"}>
              {stats.openBugs}
            </span>
            <span className="mx-1.5 text-sm text-[var(--admin-muted)]">/</span>
            <span className="text-[var(--admin-muted)]">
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
                          ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7]"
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
            <div className="flex items-center gap-2 border-b border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[11px] font-medium text-[#B45309]">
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
            className="flex justify-center bg-[#F4F4F5] p-2 overflow-hidden"
          >
            <div
              className="relative overflow-hidden rounded-lg border border-[#E5E5E7] bg-[#FFFFFF]"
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

        {/* RIGHT: GANI Live Test Reports, Smoke Test, Services Ping & Bug Radar */}
        <div className="xl:col-span-4 space-y-4">
          <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--admin-border)] px-4 py-3">
              <div>
                <h3 className="text-sm font-bold text-[var(--admin-text)]">
                  GANI Test Reports
                </h3>
                <p className="text-[10px] text-[var(--admin-muted)] inline-flex items-center gap-1 mt-0.5 tabular-nums">
                  <Clock className="h-3 w-3 shrink-0" />
                  {latestReport
                    ? `Last tested: ${new Date(latestReport.testedAt).toLocaleString("en-IN")}`
                    : "Not tested yet"}
                </p>
              </div>
              <button
                type="button"
                disabled={auditing}
                onClick={runFullAudit}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--admin-accent)] px-3 py-1.5 text-[11px] font-semibold text-[var(--admin-accent-text)] disabled:opacity-50"
              >
                {auditing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                {auditing ? "Testing..." : "Run Audit"}
              </button>
            </div>

            {/* Pre-Launch Mode Toggle Bar */}
            <div className="flex items-center justify-between gap-2 border-b border-[var(--admin-border)] bg-[var(--admin-surface-2)]/50 px-4 py-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[var(--admin-text)]">
                  Pre-Launch Mode
                </p>
                <p className="text-[10px] text-[var(--admin-muted)] leading-tight">
                  {preLaunchMode
                    ? "0 visits in 24h treated as neutral INFO"
                    : "0 visits in 24h flagged as warning"}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preLaunchMode}
                onClick={togglePreLaunchMode}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition ${
                  preLaunchMode
                    ? "border-[var(--admin-accent)] bg-[var(--admin-accent)]"
                    : "border-[var(--admin-border-strong)] bg-[var(--admin-surface)]"
                }`}
                title="Toggle Pre-Launch Mode"
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full bg-[var(--admin-accent-text)] transition-transform ${
                    preLaunchMode ? "translate-x-4" : "translate-x-0.5 opacity-60"
                  }`}
                />
              </button>
            </div>

            <div className="p-3.5 space-y-3">
              {latestReport ? (
                <>
                  <div className="flex items-center justify-between rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-[var(--admin-muted)] truncate">
                        Health Score · {latestReport.targetPath}
                      </p>
                      <p className="text-xl font-bold tabular-nums text-[var(--admin-text)]">
                        {latestReport.score}%
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold shrink-0 ${
                        latestReport.score >= 85
                          ? "border border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]"
                          : latestReport.score >= 60
                            ? "border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
                            : "border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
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
                          <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0 mt-0.5" />
                        ) : chk.status === "info" ? (
                          <Info className="h-4 w-4 text-[var(--admin-muted)] shrink-0 mt-0.5" />
                        ) : chk.status === "warn" ? (
                          <AlertTriangle className="h-4 w-4 text-[#D97706] shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="h-4 w-4 text-[#DC2626] shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-[11px] font-semibold text-[var(--admin-text)]">
                              {chk.label}
                            </p>
                            {chk.status === "info" && (
                              <span className="rounded-full border border-[var(--admin-border-strong)] bg-[var(--admin-surface)] px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-[var(--admin-muted)]">
                                {chk.badge || "INFO"}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-[var(--admin-muted)] leading-snug tabular-nums">
                            {chk.detail}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="py-4 text-center text-xs text-[var(--admin-muted)]">
                  Click <strong>Run Audit</strong> to run the multi-page smoke
                  test, services ping, SSL, speed, categories, traffic &amp;
                  bugs check.
                </p>
              )}
            </div>
          </div>

          {/* Multi-Page Smoke Test */}
          <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--admin-border)] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-[var(--admin-muted)]" />
                <h3 className="text-xs font-bold text-[var(--admin-text)]">
                  Multi-Page Smoke Test
                </h3>
              </div>
              <span className="text-[10px] tabular-nums text-[var(--admin-muted)]">
                {smokeResults.length > 0
                  ? `${smokeResults.filter((r) => r.ok).length}/${smokeResults.length} OK`
                  : `${SMOKE_TEST_ROUTES.length} routes`}
              </span>
            </div>
            <div className="p-3 space-y-1.5">
              {SMOKE_TEST_ROUTES.map((routePath) => {
                const res = smokeResults.find((r) => r.path === routePath);
                const statusBadge = !res
                  ? "border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-muted)]"
                  : res.ok
                    ? "border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]"
                    : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]";
                return (
                  <div
                    key={routePath}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)]/60 px-2.5 py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewPath(routePath)}
                      className="min-w-0 truncate text-left font-mono text-[11px] text-[var(--admin-text)] hover:underline"
                      title={`Preview ${routePath}`}
                    >
                      {routePath}
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                      <span
                        className={`rounded-full border px-1.5 py-0.5 text-[9px] font-bold ${statusBadge}`}
                      >
                        {!res ? "—" : res.status > 0 ? res.status : "ERR"}
                      </span>
                      <span className="w-12 text-right text-[10px] text-[var(--admin-muted)]">
                        {res ? `${res.latencyMs}ms` : "—"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Read-Only Services Ping */}
          <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--admin-border)] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[var(--admin-muted)]" />
                <h3 className="text-xs font-bold text-[var(--admin-text)]">
                  Services Ping (Read-Only)
                </h3>
              </div>
              <button
                type="button"
                disabled={pingingServices}
                onClick={pingServices}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2 py-1 text-[10px] font-semibold text-[var(--admin-text)] hover:opacity-85 disabled:opacity-50"
              >
                {pingingServices ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <RefreshCw className="h-3 w-3" />
                )}
                Ping
              </button>
            </div>
            <div className="p-3 space-y-2">
              {servicePings.length === 0 ? (
                <p className="py-2 text-center text-[11px] text-[var(--admin-muted)]">
                  Click <strong>Ping</strong> or <strong>Run Audit</strong> to
                  check Firestore read latency and webhook reachability.
                </p>
              ) : (
                servicePings.map((svc) => {
                  const badgeCls =
                    svc.state === "online"
                      ? "border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]"
                      : svc.state === "reachable"
                        ? "border-[var(--admin-border-strong)] bg-[var(--admin-surface)] text-[var(--admin-text)]"
                        : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]";
                  return (
                    <div
                      key={svc.id}
                      className="rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)]/60 px-2.5 py-2 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--admin-text)] min-w-0">
                          {svc.kind === "firestore" ? (
                            <Database className="h-3 w-3 shrink-0 text-[var(--admin-muted)]" />
                          ) : (
                            <Globe className="h-3 w-3 shrink-0 text-[var(--admin-muted)]" />
                          )}
                          <span className="truncate">{svc.label}</span>
                        </span>
                        <span className="text-[10px] font-semibold tabular-nums text-[var(--admin-muted)] shrink-0">
                          {svc.latencyMs}ms
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-[10px] text-[var(--admin-muted)]">
                          {svc.target}
                        </span>
                        <span
                          className={`rounded-full border px-1.5 py-0.5 text-[9px] font-semibold tabular-nums shrink-0 ${badgeCls}`}
                        >
                          {svc.state === "online"
                            ? svc.kind === "firestore"
                              ? "READ OK"
                              : `HTTP ${svc.status}`
                            : svc.state === "reachable"
                              ? `HTTP ${svc.status}`
                              : svc.status
                                ? `HTTP ${svc.status}`
                                : "ERR"}
                        </span>
                      </div>
                      <p className="text-[10px] text-[var(--admin-muted)] leading-snug tabular-nums">
                        {svc.detail}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Frontend Bug & Crash Radar */}
          <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--admin-border)] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[var(--admin-success-text)]" />
                <h3 className="text-xs font-bold text-[var(--admin-text)]">
                  Bug &amp; Crash Radar
                </h3>
              </div>
              <span className="text-[10px] tabular-nums text-[var(--admin-muted)]">
                {stats.openBugs} open · {stats.openGroups} unique
              </span>
            </div>
            <div className="p-3 space-y-2 max-h-[300px] overflow-y-auto">
              {groupedErrors.length === 0 ? (
                <p className="py-3 text-center text-[11px] text-[var(--admin-muted)]">
                  No frontend errors or crashes reported.
                </p>
              ) : (
                groupedErrors.slice(0, 15).map((group) => {
                  const isCopied = copiedErrorKey === group.key;
                  return (
                    <div
                      key={group.key}
                      className={`rounded-xl border p-2.5 space-y-1.5 ${
                        group.isResolved
                          ? "border-[var(--admin-border)] bg-[var(--admin-surface-2)] opacity-60"
                          : "border-[#FECACA] bg-[#FEF2F2]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[11px] font-semibold text-[var(--admin-text)] break-words min-w-0">
                          {group.message}
                        </p>
                        {group.count > 1 && (
                          <span className="shrink-0 rounded-full border border-[var(--admin-border-strong)] bg-[var(--admin-surface)] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[var(--admin-text)]">
                            ×{group.count}
                          </span>
                        )}
                      </div>

                      {group.hint && (
                        <div className="flex items-start gap-1.5 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)]/80 px-2 py-1 text-[10px] text-[var(--admin-muted)]">
                          <Info className="h-3 w-3 shrink-0 mt-0.5" />
                          <span>{group.hint}</span>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] text-[var(--admin-muted)] truncate">
                          {group.path}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => copyErrorCard(group)}
                            title="Copy full error & route"
                            className="inline-flex items-center gap-1 rounded border border-[var(--admin-border)] bg-[var(--admin-surface)] px-1.5 py-0.5 text-[10px] text-[var(--admin-text)] hover:opacity-85"
                          >
                            {isCopied ? (
                              <>
                                <Check className="h-3 w-3 text-[#16A34A]" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                Copy
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleResolveGroup(group)}
                            className="rounded border border-[var(--admin-border)] bg-[var(--admin-surface)] px-1.5 py-0.5 text-[10px]"
                          >
                            {group.isResolved ? (
                              <RotateCcw className="h-3 w-3" />
                            ) : (
                              "Resolve"
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeErrorGroup(group)}
                            title="Delete error group"
                            className="rounded border border-[var(--admin-border)] bg-[var(--admin-surface)] p-0.5 text-[var(--admin-muted)] hover:text-[#DC2626]"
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
        <div className="fixed inset-0 z-50 flex flex-col bg-[#FFFFFF]">
          <div className="flex items-center justify-between border-b border-[#E5E5E7] bg-[#FFFFFF] px-4 py-3 text-[#111111]">
            <span className="text-xs font-bold">
              Live Storefront · {previewPath}
            </span>
            <button
              type="button"
              onClick={() => setFullscreen(false)}
              className="cursor-pointer rounded-lg border border-[#D4D4D8] bg-[#FFFFFF] p-1.5 text-[#111111] hover:bg-[#F4F4F5]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <iframe
            src={iframeSrc}
            title="Live Fullscreen"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
            className="flex-1 w-full border-0 bg-[#F7F7F8]"
          />
        </div>
      )}
    </div>
  );
}
