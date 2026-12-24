"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Gauge,
  Megaphone,
  MessageCircle,
  Monitor,
  Package,
  Play,
  RefreshCw,
  Save,
  ShieldAlert,
  Smartphone,
  Timer,
  Users,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

export interface OverviewOpsSuiteProps {
  orders?: Array<Record<string, unknown>>;
  products?: Array<Record<string, unknown>>;
  siteVisits?: Array<Record<string, unknown>>;
  siteErrors?: Array<Record<string, unknown>>;
  onOpenLiveTab?: () => void;
  onOpenOrders?: () => void;
  onOpenProducts?: () => void;
}

interface AuditCheck {
  name: string;
  path?: string;
  status: "PASS" | "WARN" | "FAIL";
  detail?: string;
  ms?: number;
}

interface AuditRecord {
  id: string;
  score: number;
  avgMs: number;
  createdAtMs: number;
  passCount: number;
  warnCount: number;
  failCount: number;
  checks: AuditCheck[];
  source?: string;
}

interface VisitRecord {
  id: string;
  createdAtMs: number;
  path: string;
  device: string;
  ttfbMs?: number;
  lcpMs?: number;
}

interface SiteErrorRecord {
  id: string;
  message: string;
  path: string;
  source: string;
  createdAtMs: number;
}

interface StoreControls {
  maintenanceMode: boolean;
  codEnabled: boolean;
  announcementEnabled: boolean;
  announcementText: string;
}

interface SpikeAlert {
  severity: "critical" | "warning";
  title: string;
  detail: string;
  atMs: number;
}

const DEFAULT_CONTROLS: StoreControls = {
  maintenanceMode: false,
  codEnabled: true,
  announcementEnabled: false,
  announcementText: "Festival Specials Live Now — Free Shipping Above ₹999",
};

const STOREFRONT_PING_PATHS = [
  { name: "Home Page", path: "/" },
  { name: "Cart / Checkout", path: "/cart" },
  { name: "Diwali Ka Dhamaka", path: "/category/diwali-ka-dhamaka" },
  { name: "Fashion Wear", path: "/category/fashion-wear" },
  { name: "Electronics", path: "/category/electronics" },
];

const AUTO_INTERVAL_SEC = 300; // 5 minutes
const AUTO_MONITOR_KEY = "lenka_auto_monitor_5m";
const SPIKE_THRESHOLD_MS = 1500;

function toMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof val === "number") return val > 1e12 ? val : val * 1000;
  if (typeof val === "string") {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof val === "object") {
    const obj = val as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === "function") return obj.toMillis();
    if (typeof obj.seconds === "number") return obj.seconds * 1000;
  }
  return 0;
}

function getNextFestival(): { name: string; days: number; dateLabel: string } {
  const now = new Date();
  const festivals = [
    { name: "New Year", month: 0, day: 1 },
    { name: "Sankranti", month: 0, day: 14 },
    { name: "Ugadi", month: 2, day: 19 },
    { name: "Raksha Bandhan", month: 7, day: 28 },
    { name: "Ganesh Chaturthi", month: 8, day: 14 },
    { name: "Diwali", month: 10, day: 8 },
  ];

  let bestName = "Sankranti";
  let bestDays = 365;
  let bestDate = new Date();

  for (let i = 0; i < festivals.length; i++) {
    const f = festivals[i];
    const target = new Date(now.getFullYear(), f.month, f.day);
    if (target.getTime() < now.getTime() - 86400000) {
      target.setFullYear(now.getFullYear() + 1);
    }
    const diff = Math.max(
      0,
      Math.ceil((target.getTime() - now.getTime()) / 86400000)
    );
    if (diff < bestDays) {
      bestDays = diff;
      bestName = f.name;
      bestDate = target;
    }
  }

  return {
    name: bestName,
    days: bestDays,
    dateLabel: bestDate.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }),
  };
}

function formatAgo(ms: number): string {
  if (!ms) return "Never";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ms).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatCountdown(sec: number): string {
  const safe = Math.max(0, sec);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function cleanPhoneForWa(raw: unknown): string {
  if (!raw) return "";
  const digits = String(raw).replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11 && digits.length <= 13) return digits;
  return "";
}

export function OverviewOpsSuite({
  orders = [],
  products = [],
  siteVisits: propVisits,
  siteErrors: propErrors,
  onOpenLiveTab,
  onOpenOrders,
  onOpenProducts,
}: OverviewOpsSuiteProps) {
  const [audits, setAudits] = useState<AuditRecord[]>([]);
  const [liveVisits, setLiveVisits] = useState<VisitRecord[]>([]);
  const [liveErrors, setLiveErrors] = useState<SiteErrorRecord[]>([]);
  const [vitalsList, setVitalsList] = useState<
    Array<{ ttfbMs: number; lcpMs: number; path: string; createdAtMs: number }>
  >([]);
  const [controls, setControls] = useState<StoreControls>(DEFAULT_CONTROLS);
  const [savingControls, setSavingControls] = useState(false);
  const [controlsSavedMsg, setControlsSavedMsg] = useState("");
  const [runningTest, setRunningTest] = useState(false);
  const [lastRunMsg, setLastRunMsg] = useState("");

  // 5-Min Auto Health Monitor state
  const [autoMonitorEnabled, setAutoMonitorEnabled] = useState(true);
  const [secondsToNextPing, setSecondsToNextPing] = useState(AUTO_INTERVAL_SEC);
  const [spikeAlert, setSpikeAlert] = useState<SpikeAlert | null>(null);
  const [browserAlertReady, setBrowserAlertReady] = useState(false);
  const prevAvgMsRef = useRef<number>(0);
  const runningRef = useRef(false);

  // Load saved Auto Monitor toggle & notification permission
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(AUTO_MONITOR_KEY);
      if (saved === "0") setAutoMonitorEnabled(false);
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        setBrowserAlertReady(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleAutoMonitor = () => {
    setAutoMonitorEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(AUTO_MONITOR_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      if (next) setSecondsToNextPing(AUTO_INTERVAL_SEC);
      return next;
    });
  };

  const requestBrowserAlerts = async () => {
    if (typeof Notification === "undefined") return;
    try {
      const perm = await Notification.requestPermission();
      setBrowserAlertReady(perm === "granted");
    } catch {
      // Ignore permission errors
    }
  };

  const fireBrowserNotification = useCallback(
    (title: string, body: string) => {
      if (!browserAlertReady || typeof Notification === "undefined") return;
      try {
        new Notification(title, { body });
      } catch {
        // Ignore notification errors
      }
    },
    [browserAlertReady]
  );

  // Subscribe to GANI Audits
  useEffect(() => {
    const qAudits = query(
      collection(db, "gani_audits"),
      orderBy("createdAt", "desc"),
      limit(12)
    );
    const unsub = onSnapshot(
      qAudits,
      (snap) => {
        const rows: AuditRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          const checksRaw = Array.isArray(d.checks)
            ? (d.checks as AuditCheck[])
            : [];
          let passCount = 0;
          let warnCount = 0;
          let failCount = 0;
          for (let i = 0; i < checksRaw.length; i++) {
            const st = String(checksRaw[i]?.status || "").toUpperCase();
            if (st === "PASS") passCount++;
            else if (st === "WARN") warnCount++;
            else failCount++;
          }
          const avgMsFromChecks = (() => {
            let sum = 0;
            let count = 0;
            for (let i = 0; i < checksRaw.length; i++) {
              const m = Number(checksRaw[i]?.ms || 0);
              if (m > 0) {
                sum += m;
                count++;
              }
            }
            return count > 0 ? Math.round(sum / count) : 0;
          })();
          rows.push({
            id: docSnap.id,
            score: Number(d.score ?? (failCount === 0 ? 96 : 72)),
            avgMs: Number(d.avgMs ?? d.loadTimeMs ?? avgMsFromChecks),
            createdAtMs: toMillis(d.createdAt ?? d.timestamp),
            passCount: Number(d.passCount ?? passCount),
            warnCount: Number(d.warnCount ?? warnCount),
            failCount: Number(d.failCount ?? failCount),
            checks: checksRaw,
            source: typeof d.source === "string" ? d.source : undefined,
          });
        });
        setAudits(rows);
        if (rows[0]?.avgMs > 0) {
          prevAvgMsRef.current = rows[0].avgMs;
        }
      },
      () => {}
    );
    return () => unsub();
  }, []);

  // Subscribe to site_visits (fallback if not provided by props)
  useEffect(() => {
    if (propVisits && propVisits.length > 0) {
      const normalized: VisitRecord[] = propVisits.map((d, idx) => ({
        id: String(d.id || idx),
        createdAtMs: toMillis(d.createdAt ?? d.timestamp ?? d.time),
        path: String(d.path || d.page || "/"),
        device: String(d.device || d.userAgent || "desktop").toLowerCase(),
        ttfbMs: Number(d.ttfbMs || 0) || undefined,
        lcpMs: Number(d.lcpMs || 0) || undefined,
      }));
      setLiveVisits(normalized);
      return;
    }

    const qVisits = query(
      collection(db, "site_visits"),
      orderBy("timestamp", "desc"),
      limit(300)
    );
    const unsub = onSnapshot(
      qVisits,
      (snap) => {
        const rows: VisitRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          rows.push({
            id: docSnap.id,
            createdAtMs: toMillis(d.timestamp ?? d.createdAt),
            path: String(d.path || d.page || "/"),
            device: String(d.device || d.userAgent || "desktop").toLowerCase(),
            ttfbMs: Number(d.ttfbMs || 0) || undefined,
            lcpMs: Number(d.lcpMs || 0) || undefined,
          });
        });
        setLiveVisits(rows);
      },
      () => {}
    );
    return () => unsub();
  }, [propVisits]);

  // Subscribe to site_errors (fallback if not provided by props)
  useEffect(() => {
    if (propErrors) {
      setLiveErrors(
        propErrors.map((d, idx) => ({
          id: String(d.id || idx),
          message: String(d.message || "Frontend error"),
          path: String(d.path || "/"),
          source: String(d.source || "client"),
          createdAtMs: toMillis(d.timestamp ?? d.createdAt),
        }))
      );
      return;
    }
    const qErr = query(
      collection(db, "site_errors"),
      orderBy("timestamp", "desc"),
      limit(50)
    );
    const unsub = onSnapshot(
      qErr,
      (snap) => {
        const rows: SiteErrorRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          rows.push({
            id: docSnap.id,
            message: String(d.message || "Frontend error"),
            path: String(d.path || "/"),
            source: String(d.source || "client"),
            createdAtMs: toMillis(d.timestamp ?? d.createdAt),
          });
        });
        setLiveErrors(rows);
      },
      () => {}
    );
    return () => unsub();
  }, [propErrors]);

  // Subscribe to real customer Web Vitals
  useEffect(() => {
    const qVitals = query(
      collection(db, "site_vitals"),
      orderBy("createdAt", "desc"),
      limit(120)
    );
    const unsub = onSnapshot(
      qVitals,
      (snap) => {
        const rows: Array<{
          ttfbMs: number;
          lcpMs: number;
          path: string;
          createdAtMs: number;
        }> = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          rows.push({
            ttfbMs: Number(d.ttfbMs || 0),
            lcpMs: Number(d.lcpMs || 0),
            path: String(d.path || "/"),
            createdAtMs: toMillis(d.createdAt ?? d.timestamp),
          });
        });
        setVitalsList(rows);
      },
      () => {}
    );
    return () => unsub();
  }, []);

  // Subscribe to Quick Store Controls
  useEffect(() => {
    const ref = doc(db, "stats", "store_controls");
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as Partial<StoreControls>;
          setControls({
            maintenanceMode: Boolean(d.maintenanceMode),
            codEnabled: d.codEnabled !== false,
            announcementEnabled: Boolean(d.announcementEnabled),
            announcementText:
              typeof d.announcementText === "string"
                ? d.announcementText
                : DEFAULT_CONTROLS.announcementText,
          });
        }
      },
      () => {}
    );
    return () => unsub();
  }, []);

  const latestAudit = audits[0] || null;
  const festival = useMemo(() => getNextFestival(), []);

  // Live Test Audit (shared by Manual Click & 5-Min Auto Monitor)
  const runLiveAudit = useCallback(
    async (source: "overview_quick_audit" | "auto_5m_monitor") => {
      if (runningRef.current) return;
      runningRef.current = true;
      setRunningTest(true);
      setLastRunMsg("");
      try {
        const checks: AuditCheck[] = [];
        let totalMs = 0;
        let msCount = 0;
        let passCount = 0;
        let warnCount = 0;
        let failCount = 0;
        const failedNames: string[] = [];
        const slowNames: string[] = [];

        for (let i = 0; i < STOREFRONT_PING_PATHS.length; i++) {
          const target = STOREFRONT_PING_PATHS[i];
          const t0 = performance.now();
          try {
            const res = await fetch(target.path, {
              method: "GET",
              cache: "no-store",
            });
            const ms = Math.round(performance.now() - t0);
            totalMs += ms;
            msCount++;
            if (res.ok && ms < SPIKE_THRESHOLD_MS) {
              passCount++;
              checks.push({
                name: target.name,
                path: target.path,
                status: "PASS",
                ms,
                detail: `HTTP ${res.status} in ${ms} ms`,
              });
            } else if (res.ok) {
              warnCount++;
              slowNames.push(`${target.name} (${ms} ms)`);
              checks.push({
                name: target.name,
                path: target.path,
                status: "WARN",
                ms,
                detail: `Slow response (${ms} ms)`,
              });
            } else {
              failCount++;
              failedNames.push(`${target.name} (HTTP ${res.status})`);
              checks.push({
                name: target.name,
                path: target.path,
                status: "FAIL",
                ms,
                detail: `HTTP ${res.status}`,
              });
            }
          } catch {
            failCount++;
            failedNames.push(`${target.name} (offline/error)`);
            checks.push({
              name: target.name,
              path: target.path,
              status: "FAIL",
              ms: 0,
              detail: "Network or route check failed",
            });
          }
        }

        const avgMs = msCount > 0 ? Math.round(totalMs / msCount) : 0;
        const prevMs = prevAvgMsRef.current;
        const score = Math.max(
          0,
          Math.min(100, Math.round(100 - failCount * 20 - warnCount * 6))
        );

        await addDoc(collection(db, "gani_audits"), {
          score,
          avgMs,
          loadTimeMs: avgMs,
          passCount,
          warnCount,
          failCount,
          checks,
          source,
          createdAt: serverTimestamp(),
        });

        // Detect route failures or latency spikes
        if (failCount > 0) {
          const msg = `Route check failed: ${failedNames.join(", ")}`;
          setSpikeAlert({
            severity: "critical",
            title: `Downtime Alert (${failCount} route${failCount > 1 ? "s" : ""} failed)`,
            detail: msg,
            atMs: Date.now(),
          });
          fireBrowserNotification("LENKA STORES Alert", msg);
          await addDoc(collection(db, "site_errors"), {
            message: msg.slice(0, 350),
            path: failedNames[0] || "/",
            source: "auto_5m_monitor",
            timestamp: serverTimestamp(),
          }).catch(() => {});
        } else if (
          avgMs >= SPIKE_THRESHOLD_MS ||
          (prevMs > 0 && avgMs >= prevMs * 2 && avgMs >= 800)
        ) {
          const msg =
            slowNames.length > 0
              ? `Slow routes: ${slowNames.join(", ")} (Avg ${avgMs} ms)`
              : `Average response jumped from ${prevMs} ms to ${avgMs} ms`;
          setSpikeAlert({
            severity: "warning",
            title: `Speed Spike Detected (${avgMs} ms avg)`,
            detail: msg,
            atMs: Date.now(),
          });
          fireBrowserNotification("LENKA STORES Speed Spike", msg);
        }

        prevAvgMsRef.current = avgMs || prevAvgMsRef.current;
        setSecondsToNextPing(AUTO_INTERVAL_SEC);
        setLastRunMsg(
          `${source === "auto_5m_monitor" ? "Auto" : "Manual"} audit saved: ${score}% • Avg ${avgMs} ms`
        );
      } catch {
        setLastRunMsg("Audit failed — check Firestore rules");
      } finally {
        runningRef.current = false;
        setRunningTest(false);
      }
    },
    [fireBrowserNotification]
  );

  // 5-Minute Countdown Loop (pauses when tab is hidden)
  useEffect(() => {
    if (!autoMonitorEnabled) return;
    const id = window.setInterval(() => {
      if (document.hidden || runningRef.current) return;
      setSecondsToNextPing((prev) => {
        if (prev <= 1) {
          void runLiveAudit("auto_5m_monitor");
          return AUTO_INTERVAL_SEC;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [autoMonitorEnabled, runLiveAudit]);

  // Derived traffic, speed, device, peak-hour & funnel metrics
  const analytics = useMemo(() => {
    const now = Date.now();
    const oneHourAgo = now - 3600000;
    const fiveMinAgo = now - 300000;
    const twentyFourHoursAgo = now - 86400000;

    let active5m = 0;
    let visits1h = 0;
    let visits24h = 0;
    let mobileCount = 0;
    let desktopCount = 0;
    let productViewCount = 0;
    let cartViewCount = 0;
    const hourlyCounts = new Array<number>(24).fill(0);

    for (let i = 0; i < liveVisits.length; i++) {
      const v = liveVisits[i];
      if (!v.createdAtMs) continue;
      if (v.createdAtMs >= fiveMinAgo) active5m++;
      if (v.createdAtMs >= oneHourAgo) visits1h++;
      if (v.createdAtMs >= twentyFourHoursAgo) {
        visits24h++;
        const hr = new Date(v.createdAtMs).getHours();
        if (hr >= 0 && hr < 24) hourlyCounts[hr]++;
      }
      if (
        v.device.indexOf("mobile") >= 0 ||
        v.device.indexOf("android") >= 0 ||
        v.device.indexOf("iphone") >= 0
      ) {
        mobileCount++;
      } else {
        desktopCount++;
      }
      const p = v.path.toLowerCase();
      if (p.indexOf("/product") >= 0 || p.indexOf("/category") >= 0) {
        productViewCount++;
      }
      if (p.indexOf("/cart") >= 0 || p.indexOf("/checkout") >= 0) {
        cartViewCount++;
      }
    }

    let maxHourVal = 1;
    let peakHour = 0;
    for (let h = 0; h < 24; h++) {
      if (hourlyCounts[h] > maxHourVal) {
        maxHourVal = hourlyCounts[h];
        peakHour = h;
      }
    }

    let ttfbSum = 0;
    let ttfbN = 0;
    let lcpSum = 0;
    let lcpN = 0;
    for (let i = 0; i < vitalsList.length; i++) {
      const vt = vitalsList[i];
      if (vt.ttfbMs > 0 && vt.ttfbMs < 15000) {
        ttfbSum += vt.ttfbMs;
        ttfbN++;
      }
      if (vt.lcpMs > 0 && vt.lcpMs < 20000) {
        lcpSum += vt.lcpMs;
        lcpN++;
      }
    }
    const avgTtfbMs = ttfbN > 0 ? Math.round(ttfbSum / ttfbN) : 0;
    const avgLcpMs = lcpN > 0 ? Math.round(lcpSum / lcpN) : 0;

    const chartPoints: Array<{ label: string; users: number; speedMs: number }> =
      [];
    if (audits.length > 0) {
      const ordered = audits.slice(0, 8).reverse();
      for (let i = 0; i < ordered.length; i++) {
        const a = ordered[i];
        const bucketStart = a.createdAtMs - 900000;
        const bucketEnd = a.createdAtMs + 900000;
        let usersNear = 0;
        for (let j = 0; j < liveVisits.length; j++) {
          const ts = liveVisits[j].createdAtMs;
          if (ts >= bucketStart && ts <= bucketEnd) usersNear++;
        }
        chartPoints.push({
          label: a.createdAtMs
            ? new Date(a.createdAtMs).toLocaleTimeString("en-IN", {
                hour: "2-digit",
                minute: "2-digit",
              })
            : `#${i + 1}`,
          users: usersNear,
          speedMs: a.avgMs || avgTtfbMs || 240,
        });
      }
    } else {
      for (let b = 5; b >= 0; b--) {
        const end = now - b * 600000;
        const start = end - 600000;
        let cnt = 0;
        for (let j = 0; j < liveVisits.length; j++) {
          const ts = liveVisits[j].createdAtMs;
          if (ts >= start && ts <= end) cnt++;
        }
        chartPoints.push({
          label: new Date(end).toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
          }),
          users: cnt,
          speedMs: avgTtfbMs || 0,
        });
      }
    }

    const deviceTotal = mobileCount + desktopCount;
    const mobilePct =
      deviceTotal > 0 ? Math.round((mobileCount / deviceTotal) * 100) : 0;
    const desktopPct = deviceTotal > 0 ? 100 - mobilePct : 0;

    return {
      active5m,
      visits1h,
      visits24h,
      mobilePct,
      desktopPct,
      hourlyCounts,
      maxHourVal,
      peakHour,
      productViewCount,
      cartViewCount,
      avgTtfbMs,
      avgLcpMs,
      chartPoints,
    };
  }, [audits, liveVisits, vitalsList]);

  // Stock risk & Pending UTR aging (> 1 hour)
  const opsAlerts = useMemo(() => {
    const outOfStock: Array<{ name: string; stock: number }> = [];
    const lowStock: Array<{ name: string; stock: number }> = [];

    for (let i = 0; i < products.length; i++) {
      const p = products[i];
      const name = String(p.name || p.title || "Unnamed Product");
      const stock = Number(p.stock ?? 999);
      const active = p.active !== false;
      if (!active) continue;
      if (stock <= 0) outOfStock.push({ name, stock });
      else if (stock <= 5) lowStock.push({ name, stock });
    }

    const agingUtrs: Array<{
      id: string;
      customerName: string;
      amount: number;
      ageMin: number;
      waPhone: string;
    }> = [];
    const now = Date.now();
    for (let i = 0; i < orders.length; i++) {
      const o = orders[i];
      const status = String(o.status || o.paymentStatus || "").toLowerCase();
      const isPendingUtr =
        status.indexOf("pending") >= 0 || status.indexOf("utr") >= 0;
      if (!isPendingUtr) continue;
      const createdMs = toMillis(o.createdAt ?? o.timestamp ?? o.date);
      const ageMin = createdMs > 0 ? Math.floor((now - createdMs) / 60000) : 0;
      if (ageMin >= 60 || ageMin === 0) {
        agingUtrs.push({
          id: String(o.id || o.orderId || `ORD-${i + 1}`),
          customerName: String(
            o.customerName ||
              o.name ||
              (o.customer as Record<string, unknown>)?.name ||
              "Customer"
          ),
          amount: Number(o.total ?? o.amount ?? o.totalAmount ?? 0),
          ageMin,
          waPhone: cleanPhoneForWa(
            o.phone ||
              o.mobile ||
              (o.customer as Record<string, unknown>)?.phone
          ),
        });
      }
    }

    return { outOfStock, lowStock, agingUtrs };
  }, [orders, products]);

  // Save Quick Store Controls
  const saveControls = useCallback(async (next: StoreControls) => {
    setControls(next);
    setSavingControls(true);
    setControlsSavedMsg("");
    try {
      await setDoc(
        doc(db, "stats", "store_controls"),
        {
          ...next,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setControlsSavedMsg("Saved live");
      setTimeout(() => setControlsSavedMsg(""), 2500);
    } catch {
      setControlsSavedMsg("Save failed");
    } finally {
      setSavingControls(false);
    }
  }, []);

  // 1-Click Daily Ops Report Download (CSV)
  const handleDownloadDailyReport = useCallback(() => {
    const today = new Date().toISOString().slice(0, 10);
    const lines = [
      "LENKA STORES - Daily Overview Report",
      `Date,${today}`,
      `Live Users (5m),${analytics.active5m}`,
      `Visits (1h),${analytics.visits1h}`,
      `Visits (24h),${analytics.visits24h}`,
      `Mobile Share,${analytics.mobilePct}%`,
      `Latest Health Score,${latestAudit ? `${latestAudit.score}%` : "N/A"}`,
      `Avg Audit Speed (ms),${latestAudit ? latestAudit.avgMs : "N/A"}`,
      `Real Customer TTFB (ms),${analytics.avgTtfbMs || "N/A"}`,
      `Real Customer LCP (ms),${analytics.avgLcpMs || "N/A"}`,
      `Open Frontend Errors,${liveErrors.length}`,
      `Out of Stock Products,${opsAlerts.outOfStock.length}`,
      `Low Stock Products (<=5),${opsAlerts.lowStock.length}`,
      `Pending UTR Alerts,${opsAlerts.agingUtrs.length}`,
      `Next Festival,${festival.name} (${festival.days} days left)`,
    ];
    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lenka-stores-daily-ops-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [analytics, festival, latestAudit, liveErrors.length, opsAlerts]);

  // SVG coordinates for Dual-Line Graph (Users vs Speed ms)
  const chartSvg = useMemo(() => {
    const pts = analytics.chartPoints;
    const width = 520;
    const height = 160;
    const padX = 28;
    const padY = 18;
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;

    let maxUsers = 5;
    let maxMs = 400;
    for (let i = 0; i < pts.length; i++) {
      if (pts[i].users > maxUsers) maxUsers = pts[i].users;
      if (pts[i].speedMs > maxMs) maxMs = pts[i].speedMs;
    }

    const userCoords = pts.map((p, idx) => {
      const x =
        pts.length > 1 ? padX + (idx / (pts.length - 1)) * innerW : width / 2;
      const y = padY + innerH - (p.users / maxUsers) * innerH;
      return { x, y, val: p.users, label: p.label };
    });

    const speedCoords = pts.map((p, idx) => {
      const x =
        pts.length > 1 ? padX + (idx / (pts.length - 1)) * innerW : width / 2;
      const y = padY + innerH - (p.speedMs / maxMs) * innerH;
      return { x, y, val: p.speedMs };
    });

    const userPath = userCoords
      .map(
        (c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`
      )
      .join(" ");
    const speedPath = speedCoords
      .map(
        (c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`
      )
      .join(" ");

    const latestSpeed = pts[pts.length - 1]?.speedMs || 0;
    const statusLabel =
      latestSpeed === 0
        ? "Waiting for Ping"
        : latestSpeed < 600
          ? "Fast & Stable"
          : latestSpeed < 1400
            ? "Moderate Load"
            : "Slow Under Load";

    return {
      width,
      height,
      userCoords,
      speedCoords,
      userPath,
      speedPath,
      maxUsers,
      maxMs,
      statusLabel,
    };
  }, [analytics.chartPoints]);

  const funnelBase = Math.max(1, analytics.visits24h, liveVisits.length);
  const funnelSteps = [
    { label: "Visits", count: analytics.visits24h || liveVisits.length },
    { label: "Browse", count: analytics.productViewCount },
    { label: "Cart", count: analytics.cartViewCount },
    { label: "Orders", count: orders.length },
  ];

  return (
    <section className="mt-6 space-y-4">
      {/* Spike / Downtime Alert Banner */}
      {spikeAlert && (
        <div
          className={`flex items-start justify-between gap-3 rounded-2xl border p-3.5 text-xs ${
            spikeAlert.severity === "critical"
              ? "border-red-500/40 bg-red-500/10 text-red-400"
              : "border-amber-500/40 bg-amber-500/10 text-amber-400"
          }`}
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">{spikeAlert.title}</p>
              <p className="mt-0.5 opacity-90">{spikeAlert.detail}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSpikeAlert(null)}
            aria-label="Dismiss alert"
            className="rounded-md p-1 hover:bg-black/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Row 1: Live Site Health & 5-Min Auto Monitor Strip */}
      <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--admin-border-strong)] bg-[var(--admin-bg)]">
              <Gauge className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-[var(--admin-text)]">
                  Live Site Health &amp; Auto Monitor
                </h3>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    latestAudit && latestAudit.failCount > 0
                      ? "bg-red-500/15 text-red-400"
                      : latestAudit && latestAudit.warnCount > 0
                        ? "bg-amber-500/15 text-amber-400"
                        : "bg-emerald-500/15 text-emerald-400"
                  }`}
                >
                  {latestAudit
                    ? `Score ${latestAudit.score}%`
                    : "Not Tested Yet"}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                    autoMonitorEnabled
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                      : "border-[var(--admin-border)] bg-[var(--admin-bg)] text-[var(--admin-muted)]"
                  }`}
                >
                  {autoMonitorEnabled
                    ? `Next ping in ${formatCountdown(secondsToNextPing)}`
                    : "Auto Monitor Paused"}
                </span>
              </div>
              <p className="text-xs text-[var(--admin-muted)]">
                Last tested:{" "}
                {latestAudit ? formatAgo(latestAudit.createdAtMs) : "Never"}
                {latestAudit
                  ? ` • ${latestAudit.passCount} Pass · ${latestAudit.warnCount} Warn · ${latestAudit.failCount} Fail • Avg ${latestAudit.avgMs} ms`
                  : " • Click Run Test to check all live pages"}
                {lastRunMsg ? ` • ${lastRunMsg}` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleAutoMonitor}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                autoMonitorEnabled
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                  : "border-[var(--admin-border)] bg-[var(--admin-bg)] text-[var(--admin-muted)]"
              }`}
            >
              <RefreshCw
                className={`h-3 w-3 ${autoMonitorEnabled ? "animate-spin" : ""}`}
                style={
                  autoMonitorEnabled ? { animationDuration: "8s" } : undefined
                }
              />
              Auto 5m {autoMonitorEnabled ? "ON" : "OFF"}
            </button>

            <button
              type="button"
              onClick={requestBrowserAlerts}
              title="Enable browser spike notifications"
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                browserAlertReady
                  ? "border-sky-500/30 bg-sky-500/10 text-sky-400"
                  : "border-[var(--admin-border)] bg-[var(--admin-bg)] text-[var(--admin-muted)]"
              }`}
            >
              {browserAlertReady ? (
                <Bell className="h-3.5 w-3.5" />
              ) : (
                <BellOff className="h-3.5 w-3.5" />
              )}
              {browserAlertReady ? "Alerts ON" : "Alerts"}
            </button>

            <button
              type="button"
              onClick={() => void runLiveAudit("overview_quick_audit")}
              disabled={runningTest}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--admin-border-strong)] bg-[var(--admin-accent)] px-3 py-1.5 text-xs font-medium text-[var(--admin-accent-text)] transition hover:opacity-90 disabled:opacity-60"
            >
              {runningTest ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {runningTest ? "Testing..." : "Run Test Now"}
            </button>

            <button
              type="button"
              onClick={handleDownloadDailyReport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-bg)] px-3 py-1.5 text-xs font-medium text-[var(--admin-text)] transition hover:border-[var(--admin-border-strong)]"
            >
              <Download className="h-3.5 w-3.5" />
              Daily CSV
            </button>

            {onOpenLiveTab && (
              <button
                type="button"
                onClick={onOpenLiveTab}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-bg)] px-3 py-1.5 text-xs font-medium text-[var(--admin-text)] transition hover:border-[var(--admin-border-strong)]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Live Site &amp; Health
              </button>
            )}
          </div>
        </div>

        {/* Mini Metrics Row */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-[var(--admin-muted)]">
              <Users className="h-3.5 w-3.5 text-sky-400" />
              Live Users (5m)
            </div>
            <p className="mt-1 text-lg font-semibold text-[var(--admin-text)]">
              {analytics.active5m}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-[var(--admin-muted)]">
              <Zap className="h-3.5 w-3.5 text-emerald-400" />
              Real Customer TTFB
            </div>
            <p className="mt-1 text-lg font-semibold text-[var(--admin-text)]">
              {analytics.avgTtfbMs > 0 ? `${analytics.avgTtfbMs} ms` : "Pending"}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-[var(--admin-muted)]">
              <Activity className="h-3.5 w-3.5 text-violet-400" />
              Real Customer LCP
            </div>
            <p className="mt-1 text-lg font-semibold text-[var(--admin-text)]">
              {analytics.avgLcpMs > 0 ? `${analytics.avgLcpMs} ms` : "Pending"}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-[var(--admin-muted)]">
              <ShieldAlert
                className={`h-3.5 w-3.5 ${
                  liveErrors.length > 0 ? "text-red-400" : "text-emerald-400"
                }`}
              />
              Open Crashes
            </div>
            <p
              className={`mt-1 text-lg font-semibold ${
                liveErrors.length > 0 ? "text-red-400" : "text-emerald-400"
              }`}
            >
              {liveErrors.length}
            </p>
          </div>
        </div>
      </div>

      {/* Row 2: Live Users vs Website Speed Dual Graph + Peak Traffic & Device Funnel */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--admin-text)]">
                Live Users vs Website Speed (ms)
              </h3>
              <p className="text-xs text-[var(--admin-muted)]">
                Updates automatically every 5 minutes while admin tab is open
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="inline-flex items-center gap-1 text-sky-400">
                <span className="h-2 w-2 rounded-full bg-sky-400" />
                Users
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Speed (ms)
              </span>
              <span className="rounded-full border border-[var(--admin-border)] bg-[var(--admin-bg)] px-2 py-0.5 text-[var(--admin-muted)]">
                {chartSvg.statusLabel}
              </span>
            </div>
          </div>

          <div className="mt-3 overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartSvg.width} ${chartSvg.height}`}
              className="h-44 w-full min-w-[320px]"
              preserveAspectRatio="none"
            >
              {[0.25, 0.5, 0.75, 1].map((frac) => {
                const y = 18 + (160 - 36) * (1 - frac);
                return (
                  <line
                    key={frac}
                    x1={28}
                    y1={y}
                    x2={chartSvg.width - 28}
                    y2={y}
                    stroke="currentColor"
                    strokeOpacity={0.1}
                    strokeDasharray="3 3"
                  />
                );
              })}

              {chartSvg.userPath && (
                <path
                  d={chartSvg.userPath}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {chartSvg.speedPath && (
                <path
                  d={chartSvg.speedPath}
                  fill="none"
                  stroke="#34d399"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {chartSvg.userCoords.map((c, idx) => (
                <g key={idx}>
                  <circle cx={c.x} cy={c.y} r={3.5} fill="#38bdf8" />
                  <text
                    x={c.x}
                    y={chartSvg.height - 2}
                    textAnchor="middle"
                    fontSize="9"
                    fill="currentColor"
                    opacity={0.6}
                  >
                    {c.label}
                  </text>
                </g>
              ))}
              {chartSvg.speedCoords.map((c, idx) => (
                <circle key={idx} cx={c.x} cy={c.y} r={3} fill="#34d399" />
              ))}
            </svg>
          </div>

          <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--admin-muted)]">
            <span>Max Users Scale: {chartSvg.maxUsers}</span>
            <span>Max Speed Scale: {chartSvg.maxMs} ms</span>
          </div>
        </div>

        <div className="space-y-4 xl:col-span-5">
          <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--admin-text)]">
                24h Peak Traffic Heatmap
              </h3>
              <span className="text-[11px] text-[var(--admin-muted)]">
                Peak: {String(analytics.peakHour).padStart(2, "0")}:00
              </span>
            </div>
            <div className="mt-3 flex h-16 items-end gap-1">
              {analytics.hourlyCounts.map((cnt, hr) => {
                const hPct = Math.max(
                  8,
                  Math.round((cnt / analytics.maxHourVal) * 100)
                );
                const isPeak = cnt > 0 && hr === analytics.peakHour;
                return (
                  <div
                    key={hr}
                    title={`${hr}:00 — ${cnt} visits`}
                    className={`flex-1 rounded-t-sm transition ${
                      isPeak
                        ? "bg-sky-400"
                        : cnt > 0
                          ? "bg-sky-400/50"
                          : "bg-[var(--admin-border)]"
                    }`}
                    style={{ height: `${cnt > 0 ? hPct : 10}%` }}
                  />
                );
              })}
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-[var(--admin-muted)]">
              <span>00h</span>
              <span>06h</span>
              <span>12h</span>
              <span>18h</span>
              <span>23h</span>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--admin-text)]">
                <Smartphone className="h-3.5 w-3.5 text-sky-400" />
                Mobile {analytics.mobilePct}%
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--admin-text)]">
                <Monitor className="h-3.5 w-3.5 text-emerald-400" />
                Desktop {analytics.desktopPct}%
              </span>
            </div>
            <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-[var(--admin-bg)]">
              <div
                className="bg-sky-400 transition-all"
                style={{ width: `${analytics.mobilePct}%` }}
              />
              <div
                className="bg-emerald-400 transition-all"
                style={{ width: `${analytics.desktopPct}%` }}
              />
            </div>

            <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
              {funnelSteps.map((st) => {
                const pct = Math.min(
                  100,
                  Math.round((st.count / funnelBase) * 100)
                );
                return (
                  <div
                    key={st.label}
                    className="rounded-lg border border-[var(--admin-border)] bg-[var(--admin-bg)] px-1 py-2"
                  >
                    <p className="text-[10px] text-[var(--admin-muted)]">
                      {st.label}
                    </p>
                    <p className="text-sm font-semibold text-[var(--admin-text)]">
                      {st.count}
                    </p>
                    <p className="text-[9px] text-emerald-400">{pct}%</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Quick Store Controls + Festival Countdown & Stock Risk + Pending UTR Aging */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4">
          <div className="flex items-center justify-between">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--admin-text)]">
              <Wrench className="h-4 w-4 text-[var(--admin-muted)]" />
              Quick Store Controls
            </h3>
            {controlsSavedMsg && (
              <span className="text-[11px] text-emerald-400">
                {controlsSavedMsg}
              </span>
            )}
          </div>

          <div className="mt-3 space-y-2.5">
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] px-3 py-2 text-xs">
              <span className="text-[var(--admin-text)]">
                Maintenance / Coming Soon
              </span>
              <input
                type="checkbox"
                checked={controls.maintenanceMode}
                onChange={(e) =>
                  saveControls({ ...controls, maintenanceMode: e.target.checked })
                }
                className="h-4 w-4 accent-amber-500"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] px-3 py-2 text-xs">
              <span className="text-[var(--admin-text)]">
                Cash on Delivery (COD)
              </span>
              <input
                type="checkbox"
                checked={controls.codEnabled}
                onChange={(e) =>
                  saveControls({ ...controls, codEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-emerald-500"
              />
            </label>

            <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] p-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1 text-[var(--admin-muted)]">
                  <Megaphone className="h-3 w-3" />
                  Announcement Banner
                </span>
                <input
                  type="checkbox"
                  checked={controls.announcementEnabled}
                  onChange={(e) =>
                    saveControls({
                      ...controls,
                      announcementEnabled: e.target.checked,
                    })
                  }
                  className="h-3.5 w-3.5 accent-emerald-500"
                />
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={controls.announcementText}
                  onChange={(e) =>
                    setControls({
                      ...controls,
                      announcementText: e.target.value,
                    })
                  }
                  className="min-w-0 flex-1 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] px-2 py-1 text-xs text-[var(--admin-text)] outline-none"
                />
                <button
                  type="button"
                  disabled={savingControls}
                  onClick={() => saveControls(controls)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--admin-border-strong)] bg-[var(--admin-surface)] px-2.5 py-1 text-xs font-medium text-[var(--admin-text)] hover:opacity-90"
                >
                  <Save className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4">
          <div className="flex items-center justify-between">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--admin-text)]">
              <Timer className="h-4 w-4 text-sky-400" />
              Festival Countdown &amp; Stock
            </h3>
            {onOpenProducts && (
              <button
                type="button"
                onClick={onOpenProducts}
                className="text-[11px] text-sky-400 hover:underline"
              >
                Manage
              </button>
            )}
          </div>

          <div className="mt-3 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] p-3">
            <p className="text-[11px] text-[var(--admin-muted)]">
              Next Major Festival
            </p>
            <div className="mt-0.5 flex items-baseline justify-between">
              <span className="text-base font-semibold text-[var(--admin-text)]">
                {festival.name}
              </span>
              <span className="text-sm font-semibold text-emerald-400">
                {festival.days} days
              </span>
            </div>
            <p className="text-[10px] text-[var(--admin-muted)]">
              {festival.dateLabel}
            </p>
          </div>

          <div className="mt-2.5 space-y-1.5">
            {opsAlerts.outOfStock.length === 0 &&
            opsAlerts.lowStock.length === 0 ? (
              <p className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Inventory looks healthy across active products
              </p>
            ) : (
              <>
                {opsAlerts.outOfStock.slice(0, 3).map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between rounded-lg bg-red-500/10 px-2.5 py-1.5 text-xs text-red-400"
                  >
                    <span className="truncate">{item.name}</span>
                    <span className="ml-2 font-medium">OUT</span>
                  </div>
                ))}
                {opsAlerts.lowStock.slice(0, 3).map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-400"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1 truncate">
                      <Package className="h-3 w-3 shrink-0" />
                      {item.name}
                    </span>
                    <span className="ml-2 shrink-0 font-medium">
                      {item.stock} left
                    </span>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4">
          <div className="flex items-center justify-between">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--admin-text)]">
              <Clock className="h-4 w-4 text-amber-400" />
              Pending UTR Aging Alerts
            </h3>
            {onOpenOrders && (
              <button
                type="button"
                onClick={onOpenOrders}
                className="text-[11px] text-sky-400 hover:underline"
              >
                All Orders
              </button>
            )}
          </div>

          <div className="mt-3 space-y-2">
            {opsAlerts.agingUtrs.length === 0 ? (
              <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] p-3 text-xs text-emerald-400">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" />
                  Zero delayed UTR verifications right now
                </span>
              </div>
            ) : (
              opsAlerts.agingUtrs.slice(0, 3).map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[var(--admin-text)]">
                      {u.customerName} • ₹{u.amount}
                    </p>
                    <p className="text-[10px] text-amber-400">
                      <AlertTriangle className="mr-1 inline h-3 w-3" />
                      Pending{" "}
                      {u.ageMin >= 60 ? `${Math.floor(u.ageMin / 60)}h+` : "now"}
                    </p>
                  </div>
                  {u.waPhone && (
                    <a
                      href={`https://wa.me/${u.waPhone}?text=${encodeURIComponent(
                        `Hi ${u.customerName}, thank you for ordering from LENKA STORES (₹${u.amount}). We are verifying your UTR payment — please share the screenshot if needed.`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500 px-2 py-1 text-[11px] font-medium text-white hover:opacity-90"
                    >
                      <MessageCircle className="h-3 w-3" />
                      WA
                    </a>
                  )}
                </div>
              ))
            )}

            <a
              href="/cart"
              target="_blank"
              rel="noreferrer"
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] px-3 py-2 text-xs font-medium text-[var(--admin-text)] transition hover:border-[var(--admin-border-strong)]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Test Live Checkout Flow
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
