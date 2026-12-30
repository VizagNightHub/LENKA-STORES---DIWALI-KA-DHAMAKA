"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  BellOff,
  Calendar,
  CheckCircle2,
  Clock,
  Database,
  Download,
  ExternalLink,
  Gauge,
  Info,
  Megaphone,
  MessageCircle,
  Monitor,
  Package,
  Play,
  RefreshCw,
  Rocket,
  Save,
  Share2,
  ShieldAlert,
  ShoppingBag,
  Smartphone,
  Tag,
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
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import { adminDb as db } from "@/lib/firebase";

export interface OverviewOpsSuiteProps {
  orders?: Array<Record<string, unknown>>;
  products?: Array<Record<string, unknown>>;
  siteVisits?: Array<Record<string, unknown>>;
  siteErrors?: Array<Record<string, unknown>>;
  onOpenLiveTab?: () => void;
  onOpenOrders?: () => void;
  onOpenProducts?: () => void;
  onOpenBackup?: () => void;
}

type PillTone = "pass" | "warn" | "info" | "muted" | "critical";

interface ReadinessItem {
  status: PillTone;
  label: string;
  detail: string;
}

interface ReadinessState {
  loading: boolean;
  checkedAtMs: number;
  backup: ReadinessItem;
  coupon: ReadinessItem;
  testOrders: ReadinessItem & { foundIds: string[] };
  socialLinks: ReadinessItem;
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

// Launch Readiness constants (read-only checks)
const LAUNCH_TARGET_LABEL = "Jan 1, 2027";
const LAUNCH_TARGET_MS = Date.parse("2027-01-01T00:00:00+05:30");
const BACKUP_FRESH_MS = 24 * 60 * 60 * 1000;
const TEST_COUPON_CODE = "FREE99";
const TEST_ORDER_IDS = ["LSTS911920", "LSAP135738"] as const;

const PILL_BASE =
  "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide";

function getPillToneClass(tone: PillTone): string {
  switch (tone) {
    case "pass":
      return "border-[#10B981]/35 bg-[#10B981]/15 text-[#10B981]";
    case "warn":
      return "border-[#F5B731]/35 bg-[#F5B731]/15 text-[#F5B731]";
    case "critical":
      return "border-red-500/40 bg-red-500/15 text-red-300";
    case "info":
      return "border-[#C4B8CC]/30 bg-[#C4B8CC]/10 text-[#F8F6FA]";
    default:
      return "border-[#472847] bg-[#101316]/80 text-[#C4B8CC]";
  }
}

const INITIAL_READINESS: ReadinessState = {
  loading: true,
  checkedAtMs: 0,
  backup: {
    status: "muted",
    label: "Checking…",
    detail: "Reading stats/backup_meta",
  },
  coupon: {
    status: "muted",
    label: "Checking…",
    detail: `Scanning coupons for ${TEST_COUPON_CODE}`,
  },
  testOrders: {
    status: "muted",
    label: "Checking…",
    detail: `Checking ${TEST_ORDER_IDS.join(", ")}`,
    foundIds: [],
  },
  socialLinks: {
    status: "muted",
    label: "Checking…",
    detail: "Reading stats/social_links",
  },
};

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
  onOpenBackup,
}: OverviewOpsSuiteProps) {
  const [mounted, setMounted] = useState(false);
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
  const [readiness, setReadiness] = useState<ReadinessState>(INITIAL_READINESS);

  // 5-Min Auto Health Monitor state
  const [autoMonitorEnabled, setAutoMonitorEnabled] = useState(true);
  const [secondsToNextPing, setSecondsToNextPing] = useState(AUTO_INTERVAL_SEC);
  const [spikeAlert, setSpikeAlert] = useState<SpikeAlert | null>(null);
  const [browserAlertReady, setBrowserAlertReady] = useState(false);
  const prevAvgMsRef = useRef<number>(0);
  const runningRef = useRef(false);

  // Client-mounted guard so Date/time math produces zero hydration errors
  useEffect(() => {
    setMounted(true);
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

  // Live prop check for known test orders (instant feedback, read-only)
  const propTestOrderMatches = useMemo(() => {
    const matched = new Set<string>();
    for (let i = 0; i < orders.length; i++) {
      const o = orders[i];
      const id = String(o.id || "").trim();
      const orderId = String(o.orderId || "").trim();
      for (let j = 0; j < TEST_ORDER_IDS.length; j++) {
        const target = TEST_ORDER_IDS[j];
        if (id === target || orderId === target) {
          matched.add(target);
        }
      }
    }
    return Array.from(matched);
  }, [orders]);

  // Strictly read-only Launch Readiness checks (Jan 1, 2027)
  const runReadinessChecks = useCallback(async () => {
    setReadiness((prev) => ({ ...prev, loading: true }));

    const [backupRes, couponRes, ordersRes, socialRes] = await Promise.allSettled([
      // 1. Backup metadata (stats/backup_meta)
      getDoc(doc(db, "stats", "backup_meta")),

      // 2. Promo coupon FREE99 check (doc id + code fallback)
      (async () => {
        const directSnap = await getDoc(doc(db, "coupons", TEST_COUPON_CODE));
        if (directSnap.exists()) {
          const d = directSnap.data() as Record<string, unknown>;
          return { found: true, active: d.active !== false };
        }
        const qSnap = await getDocs(
          query(collection(db, "coupons"), where("code", "==", TEST_COUPON_CODE))
        );
        if (qSnap.empty) return { found: false, active: false };
        let anyActive = false;
        qSnap.forEach((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          if (d.active !== false) anyActive = true;
        });
        return { found: true, active: anyActive };
      })(),

      // 3. Test orders existence check (LSTS911920 / LSAP135738)
      (async () => {
        const found = new Set<string>();
        const docSnaps = await Promise.all(
          TEST_ORDER_IDS.map((id) => getDoc(doc(db, "orders", id)))
        );
        docSnaps.forEach((snap, idx) => {
          if (snap.exists()) found.add(TEST_ORDER_IDS[idx]);
        });
        const qSnap = await getDocs(
          query(collection(db, "orders"), where("orderId", "in", [...TEST_ORDER_IDS]))
        );
        qSnap.forEach((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          const ordId = String(d.orderId || docSnap.id).trim();
          if (
            TEST_ORDER_IDS.includes(ordId as (typeof TEST_ORDER_IDS)[number])
          ) {
            found.add(ordId);
          }
        });
        return Array.from(found);
      })(),

      // 4. Storefront social links check (stats/social_links)
      getDoc(doc(db, "stats", "social_links")),
    ]);

    const nowMs = Date.now();

    // Resolve Backup status
    let backup: ReadinessItem;
    if (backupRes.status === "fulfilled") {
      const snap = backupRes.value;
      if (!snap.exists()) {
        backup = {
          status: "warn",
          label: "No backup recorded",
          detail: "stats/backup_meta not found yet",
        };
      } else {
        const d = snap.data() as Record<string, unknown>;
        const summaryObj =
          d.summary && typeof d.summary === "object"
            ? (d.summary as Record<string, unknown>)
            : null;
        const lastMs = toMillis(d.lastBackupAt ?? d.updatedAt);
        const totalDocs = Number(d.lastTotalDocs ?? summaryObj?.totalDocs ?? 0);
        const sizeKb = Number(d.lastSizeKb ?? 0);
        if (!lastMs) {
          backup = {
            status: "warn",
            label: "Missing timestamp",
            detail: "Run a fresh snapshot in Data & Backup",
          };
        } else {
          const ageMs = Math.max(0, nowMs - lastMs);
          const ageHrs = Math.floor(ageMs / 3600000);
          const metaParts: string[] = [formatAgo(lastMs)];
          if (totalDocs > 0) metaParts.push(`${totalDocs} docs`);
          if (sizeKb > 0) metaParts.push(`~${sizeKb} KB`);
          if (ageMs <= BACKUP_FRESH_MS) {
            backup = {
              status: "pass",
              label: "Recent (≤24h)",
              detail: metaParts.join(" · "),
            };
          } else {
            backup = {
              status: "warn",
              label:
                ageHrs >= 48
                  ? `${Math.floor(ageHrs / 24)}d old (>24h)`
                  : `${ageHrs}h old (>24h)`,
              detail: metaParts.join(" · "),
            };
          }
        }
      }
    } else {
      backup = {
        status: "warn",
        label: "Check failed",
        detail: "Could not read stats/backup_meta",
      };
    }

    // Resolve Coupon FREE99 status
    let coupon: ReadinessItem;
    if (couponRes.status === "fulfilled") {
      const { found, active } = couponRes.value;
      if (found && active) {
        coupon = {
          status: "warn",
          label: `Test coupon ${TEST_COUPON_CODE} still active`,
          detail: "Pause or remove before Jan 1 launch",
        };
      } else if (found) {
        coupon = {
          status: "pass",
          label: `${TEST_COUPON_CODE} paused`,
          detail: "Inactive and safe for launch",
        };
      } else {
        coupon = {
          status: "pass",
          label: "Clean",
          detail: `${TEST_COUPON_CODE} not found in coupons`,
        };
      }
    } else {
      coupon = {
        status: "muted",
        label: "Unavailable",
        detail: "Could not read coupons collection",
      };
    }

    // Resolve Test Orders status
    let testOrders: ReadinessItem & { foundIds: string[] };
    if (ordersRes.status === "fulfilled") {
      const foundIds = ordersRes.value;
      if (foundIds.length > 0) {
        testOrders = {
          status: "warn",
          label: `${foundIds.length} test order${foundIds.length > 1 ? "s" : ""} found`,
          detail: foundIds.join(", "),
          foundIds,
        };
      } else {
        testOrders = {
          status: "pass",
          label: "Clean",
          detail: `${TEST_ORDER_IDS.join(" & ")} not found`,
          foundIds: [],
        };
      }
    } else {
      testOrders = {
        status: "muted",
        label: "Unavailable",
        detail: "Could not query orders collection",
        foundIds: [],
      };
    }

    // Resolve Social Links status
    let socialLinks: ReadinessItem;
    if (socialRes.status === "fulfilled") {
      const snap = socialRes.value;
      if (!snap.exists()) {
        socialLinks = {
          status: "warn",
          label: "Not saved",
          detail: "stats/social_links doc missing",
        };
      } else {
        const d = snap.data() as Record<string, unknown>;
        const checks = [
          { key: "instagramUrl", name: "IG" },
          { key: "youtubeUrl", name: "YT" },
          { key: "facebookUrl", name: "FB" },
        ];
        const savedNames: string[] = [];
        for (let i = 0; i < checks.length; i++) {
          const val = d[checks[i].key];
          if (typeof val === "string" && val.trim().length > 0) {
            savedNames.push(checks[i].name);
          }
        }
        if (savedNames.length === 3) {
          socialLinks = {
            status: "pass",
            label: "Saved (3/3)",
            detail: "Instagram, YouTube & Facebook live",
          };
        } else if (savedNames.length > 0) {
          socialLinks = {
            status: "info",
            label: `Partial (${savedNames.length}/3)`,
            detail: `Saved: ${savedNames.join(", ")}`,
          };
        } else {
          socialLinks = {
            status: "warn",
            label: "Empty",
            detail: "No storefront URLs saved yet",
          };
        }
      }
    } else {
      socialLinks = {
        status: "muted",
        label: "Unavailable",
        detail: "Could not read stats/social_links",
      };
    }

    setReadiness({
      loading: false,
      checkedAtMs: nowMs,
      backup,
      coupon,
      testOrders,
      socialLinks,
    });
  }, []);

  useEffect(() => {
    if (!mounted) return;
    void runReadinessChecks();
  }, [mounted, runReadinessChecks]);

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
  const festival = useMemo(
    () => (mounted ? getNextFestival() : null),
    [mounted]
  );

  // Client-mounted Launch Readiness countdown (Jan 1, 2027) — zero hydration errors
  const launchCountdown = useMemo(() => {
    if (!mounted) return null;
    const diffMs = LAUNCH_TARGET_MS - Date.now();
    if (diffMs <= 0) {
      return { launched: true, daysLeft: 0, label: "Launch Day" };
    }
    const daysLeft = Math.ceil(diffMs / 86400000);
    return {
      launched: false,
      daysLeft,
      label: `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`,
    };
  }, [mounted]);

  // Merge Firestore test order check with live orders prop for instant accuracy
  const effectiveTestOrders = useMemo<ReadinessItem & { foundIds: string[] }>(() => {
    const merged = Array.from(
      new Set([...readiness.testOrders.foundIds, ...propTestOrderMatches])
    );
    if (merged.length > 0) {
      return {
        status: "warn",
        label: `${merged.length} test order${merged.length > 1 ? "s" : ""} found`,
        detail: merged.join(", "),
        foundIds: merged,
      };
    }
    return readiness.testOrders;
  }, [readiness.testOrders, propTestOrderMatches]);

  const readinessSummary = useMemo(() => {
    const items: ReadinessItem[] = [
      readiness.backup,
      readiness.coupon,
      effectiveTestOrders,
      readiness.socialLinks,
    ];
    let pass = 0;
    let attention = 0;
    for (let i = 0; i < items.length; i++) {
      if (items[i].status === "pass") pass++;
      else if (items[i].status === "warn" || items[i].status === "info") {
        attention++;
      }
    }
    return { pass, total: items.length, attention };
  }, [readiness.backup, readiness.coupon, effectiveTestOrders, readiness.socialLinks]);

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
    const now = mounted ? Date.now() : 0;
    const oneHourAgo = now ? now - 3600000 : Number.MAX_SAFE_INTEGER;
    const fiveMinAgo = now ? now - 300000 : Number.MAX_SAFE_INTEGER;
    const twentyFourHoursAgo = now ? now - 86400000 : Number.MAX_SAFE_INTEGER;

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
          label:
            mounted && end > 0
              ? new Date(end).toLocaleTimeString("en-IN", {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : `--:--`,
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
  }, [audits, liveVisits, mounted, vitalsList]);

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
    const now = mounted ? Date.now() : 0;
    for (let i = 0; i < orders.length; i++) {
      const o = orders[i];
      const status = String(o.status || o.paymentStatus || "").toLowerCase();
      const isPendingUtr =
        status.indexOf("pending") >= 0 || status.indexOf("utr") >= 0;
      if (!isPendingUtr) continue;
      const createdMs = toMillis(o.createdAt ?? o.timestamp ?? o.date);
      const ageMin =
        now > 0 && createdMs > 0 ? Math.floor((now - createdMs) / 60000) : 0;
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
  }, [mounted, orders, products]);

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
      `Next Festival,${festival ? `${festival.name} (${festival.days} days left)` : "N/A"}`,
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

  const renderStatusIcon = (tone: PillTone) => {
    if (tone === "pass") return <CheckCircle2 className="h-3 w-3 shrink-0" />;
    if (tone === "warn" || tone === "critical")
      return <AlertTriangle className="h-3 w-3 shrink-0" />;
    return <Info className="h-3 w-3 shrink-0" />;
  };

  return (
    <section className="mt-6 space-y-5 text-[#F8F6FA]">
      {/* Spike / Downtime Alert Banner */}
      {spikeAlert && (
        <div
          className={`flex items-start justify-between gap-3 rounded-2xl border p-3.5 text-xs shadow-sm ${
            spikeAlert.severity === "critical"
              ? "border-red-500/40 bg-red-500/10 text-red-300"
              : "border-[#F5B731]/40 bg-[#F5B731]/10 text-[#F5B731]"
          }`}
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold tracking-tight">{spikeAlert.title}</p>
              <p className="mt-0.5 tabular-nums opacity-90">{spikeAlert.detail}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSpikeAlert(null)}
            aria-label="Dismiss alert"
            className="rounded-lg border border-transparent p-1 transition hover:border-[#472847] hover:bg-[#101316]/50"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Launch Readiness (Jan 1, 2027) — Compact, Read-Only Executive Card */}
      <div className="rounded-2xl border border-[#472847] bg-[#241624] p-4 shadow-[0_10px_28px_rgba(16,19,22,0.34)] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#472847]/70 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#472847] bg-[#2E1A2E]">
              <Rocket className="h-4 w-4 text-[#F5B731]" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold tracking-tight text-[#F8F6FA]">
                  Launch Readiness ({LAUNCH_TARGET_LABEL})
                </h3>
                <span
                  className={`${PILL_BASE} tabular-nums ${
                    launchCountdown?.launched
                      ? getPillToneClass("pass")
                      : getPillToneClass("warn")
                  }`}
                >
                  <Calendar className="h-3 w-3 shrink-0" />
                  {launchCountdown ? launchCountdown.label : "— days"}
                </span>
                {!readiness.loading && (
                  <span
                    className={`${PILL_BASE} tabular-nums ${
                      readinessSummary.attention === 0
                        ? getPillToneClass("pass")
                        : getPillToneClass("warn")
                    }`}
                  >
                    {readinessSummary.pass}/{readinessSummary.total} ready
                  </span>
                )}
                <span className={`${PILL_BASE} ${getPillToneClass("muted")}`}>
                  Read-only
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#C4B8CC] tabular-nums">
                Pre-launch verification checks via isolated admin session
                {mounted && readiness.checkedAtMs > 0
                  ? ` · Checked ${formatAgo(readiness.checkedAtMs)}`
                  : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void runReadinessChecks()}
            disabled={readiness.loading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#472847] bg-[#2E1A2E] px-2.5 py-1.5 text-[11px] font-medium text-[#F8F6FA] transition hover:border-[#C4B8CC]/50 hover:bg-[#101316] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3 w-3 text-[#C4B8CC] ${
                readiness.loading ? "animate-spin" : ""
              }`}
            />
            {readiness.loading ? "Checking…" : "Re-check"}
          </button>
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          {/* 1. Last Backup Status */}
          <div className="flex flex-col justify-between gap-2 rounded-xl border border-[#472847] bg-[#2E1A2E]/75 p-3">
            <div className="flex items-start justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#C4B8CC]">
                <Database className="h-3.5 w-3.5 text-[#F5B731]" />
                Last Backup
              </span>
              <span
                className={`${PILL_BASE} tabular-nums ${getPillToneClass(
                  readiness.backup.status
                )}`}
              >
                {renderStatusIcon(readiness.backup.status)}
                {readiness.backup.label}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-[11px] text-[#C4B8CC] tabular-nums">
                {readiness.backup.detail}
              </p>
              {onOpenBackup ? (
                <button
                  type="button"
                  onClick={onOpenBackup}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 text-[10px] font-semibold text-[#F5B731] transition hover:underline"
                >
                  Open
                  <ExternalLink className="h-2.5 w-2.5" />
                </button>
              ) : (
                <span
                  title="Open Data & Backup from the admin sidebar"
                  className="shrink-0 rounded border border-[#472847] bg-[#101316]/70 px-1.5 py-0.5 text-[10px] font-medium text-[#C4B8CC]"
                >
                  Data &amp; Backup
                </span>
              )}
            </div>
          </div>

          {/* 2. Promo Coupon Check (FREE99) */}
          <div className="flex flex-col justify-between gap-2 rounded-xl border border-[#472847] bg-[#2E1A2E]/75 p-3">
            <div className="flex items-start justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#C4B8CC]">
                <Tag className="h-3.5 w-3.5 text-[#F5B731]" />
                Promo Coupon
              </span>
              <span
                className={`${PILL_BASE} ${getPillToneClass(
                  readiness.coupon.status
                )}`}
              >
                {renderStatusIcon(readiness.coupon.status)}
                {readiness.coupon.status === "warn"
                  ? "Active"
                  : readiness.coupon.label}
              </span>
            </div>
            <p className="text-[11px] text-[#F8F6FA]">
              {readiness.coupon.status === "warn" ? (
                <span className="font-medium text-[#F5B731]">
                  {readiness.coupon.label}
                </span>
              ) : (
                <span className="text-[#C4B8CC] tabular-nums">
                  {readiness.coupon.detail}
                </span>
              )}
            </p>
          </div>

          {/* 3. Test Orders Check */}
          <div className="flex flex-col justify-between gap-2 rounded-xl border border-[#472847] bg-[#2E1A2E]/75 p-3">
            <div className="flex items-start justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#C4B8CC]">
                <ShoppingBag className="h-3.5 w-3.5 text-[#F5B731]" />
                Test Orders
              </span>
              <span
                className={`${PILL_BASE} tabular-nums ${getPillToneClass(
                  effectiveTestOrders.status
                )}`}
              >
                {renderStatusIcon(effectiveTestOrders.status)}
                {effectiveTestOrders.label}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-[11px] text-[#C4B8CC] tabular-nums">
                {effectiveTestOrders.detail}
              </p>
              {onOpenOrders && effectiveTestOrders.foundIds.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenOrders}
                  className="shrink-0 cursor-pointer text-[10px] font-semibold text-[#F5B731] hover:underline"
                >
                  Review
                </button>
              )}
            </div>
          </div>

          {/* 4. Social Links Check */}
          <div className="flex flex-col justify-between gap-2 rounded-xl border border-[#472847] bg-[#2E1A2E]/75 p-3">
            <div className="flex items-start justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#C4B8CC]">
                <Share2 className="h-3.5 w-3.5 text-[#10B981]" />
                Social Links
              </span>
              <span
                className={`${PILL_BASE} tabular-nums ${getPillToneClass(
                  readiness.socialLinks.status
                )}`}
              >
                {renderStatusIcon(readiness.socialLinks.status)}
                {readiness.socialLinks.label}
              </span>
            </div>
            <p className="truncate text-[11px] text-[#C4B8CC] tabular-nums">
              {readiness.socialLinks.detail}
            </p>
          </div>
        </div>
      </div>

      {/* Row 1: Live Site Health & 5-Min Auto Monitor Strip */}
      <div className="rounded-2xl border border-[#472847] bg-[#241624] p-4 shadow-[0_10px_28px_rgba(16,19,22,0.3)] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#472847] bg-[#101316]">
              <Gauge className="h-5 w-5 text-[#10B981]" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold tracking-tight text-[#F8F6FA]">
                  Live Site Health &amp; Auto Monitor
                </h3>
                <span
                  className={`${PILL_BASE} tabular-nums ${
                    latestAudit && latestAudit.failCount > 0
                      ? getPillToneClass("critical")
                      : latestAudit && latestAudit.warnCount > 0
                        ? getPillToneClass("warn")
                        : getPillToneClass("pass")
                  }`}
                >
                  {latestAudit
                    ? `Score ${latestAudit.score}%`
                    : "Not Tested Yet"}
                </span>
                <span
                  className={`${PILL_BASE} tabular-nums ${
                    autoMonitorEnabled
                      ? getPillToneClass("pass")
                      : getPillToneClass("muted")
                  }`}
                >
                  {autoMonitorEnabled
                    ? `Next ping in ${formatCountdown(secondsToNextPing)}`
                    : "Auto Monitor Paused"}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#C4B8CC] tabular-nums">
                Last tested:{" "}
                {mounted && latestAudit
                  ? formatAgo(latestAudit.createdAtMs)
                  : latestAudit
                    ? "—"
                    : "Never"}
                {latestAudit
                  ? ` · ${latestAudit.passCount} Pass · ${latestAudit.warnCount} Warn · ${latestAudit.failCount} Fail · Avg ${latestAudit.avgMs} ms`
                  : " · Click Run Test to check all live pages"}
                {lastRunMsg ? ` · ${lastRunMsg}` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleAutoMonitor}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium tabular-nums transition ${
                autoMonitorEnabled
                  ? "border-[#10B981]/35 bg-[#10B981]/15 text-[#10B981]"
                  : "border-[#472847] bg-[#101316] text-[#C4B8CC] hover:text-[#F8F6FA]"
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
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                browserAlertReady
                  ? "border-[#F5B731]/35 bg-[#F5B731]/15 text-[#F5B731]"
                  : "border-[#472847] bg-[#101316] text-[#C4B8CC] hover:text-[#F8F6FA]"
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
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#F5B731]/40 bg-[#F5B731] px-3 py-1.5 text-xs font-semibold text-[#101316] transition hover:brightness-105 disabled:opacity-60"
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
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#472847] bg-[#2E1A2E] px-3 py-1.5 text-xs font-medium text-[#F8F6FA] transition hover:border-[#C4B8CC]/50 hover:bg-[#101316]"
            >
              <Download className="h-3.5 w-3.5 text-[#C4B8CC]" />
              Daily CSV
            </button>

            {onOpenLiveTab && (
              <button
                type="button"
                onClick={onOpenLiveTab}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#472847] bg-[#2E1A2E] px-3 py-1.5 text-xs font-medium text-[#F8F6FA] transition hover:border-[#C4B8CC]/50 hover:bg-[#101316]"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#C4B8CC]" />
                Live Site &amp; Health
              </button>
            )}
          </div>
        </div>

        {/* Mini KPI Row */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#472847] bg-[#101316]/80 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#C4B8CC]">
              <Users className="h-3.5 w-3.5 text-[#F5B731]" />
              Live Users (5m)
            </div>
            <p className="mt-1 text-xl font-semibold tracking-tight text-[#F8F6FA] tabular-nums">
              {analytics.active5m.toLocaleString("en-IN")}
            </p>
          </div>
          <div className="rounded-xl border border-[#472847] bg-[#101316]/80 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#C4B8CC]">
              <Zap className="h-3.5 w-3.5 text-[#10B981]" />
              Real Customer TTFB
            </div>
            <p className="mt-1 text-xl font-semibold tracking-tight text-[#F8F6FA] tabular-nums">
              {analytics.avgTtfbMs > 0
                ? `${analytics.avgTtfbMs.toLocaleString("en-IN")} ms`
                : "Pending"}
            </p>
          </div>
          <div className="rounded-xl border border-[#472847] bg-[#101316]/80 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#C4B8CC]">
              <Activity className="h-3.5 w-3.5 text-[#C4B8CC]" />
              Real Customer LCP
            </div>
            <p className="mt-1 text-xl font-semibold tracking-tight text-[#F8F6FA] tabular-nums">
              {analytics.avgLcpMs > 0
                ? `${analytics.avgLcpMs.toLocaleString("en-IN")} ms`
                : "Pending"}
            </p>
          </div>
          <div className="rounded-xl border border-[#472847] bg-[#101316]/80 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#C4B8CC]">
              <ShieldAlert
                className={`h-3.5 w-3.5 ${
                  liveErrors.length > 0 ? "text-red-400" : "text-[#10B981]"
                }`}
              />
              Open Crashes
            </div>
            <p
              className={`mt-1 text-xl font-semibold tracking-tight tabular-nums ${
                liveErrors.length > 0 ? "text-red-300" : "text-[#10B981]"
              }`}
            >
              {liveErrors.length.toLocaleString("en-IN")}
            </p>
          </div>
        </div>
      </div>

      {/* Row 2: Live Users vs Website Speed Dual Graph + Peak Traffic & Device Funnel */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="rounded-2xl border border-[#472847] bg-[#241624] p-4 shadow-[0_10px_28px_rgba(16,19,22,0.28)] sm:p-5 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold tracking-tight text-[#F8F6FA]">
                Live Users vs Website Speed (ms)
              </h3>
              <p className="text-xs text-[#C4B8CC]">
                Updates automatically every 5 minutes while admin tab is open
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-[#F5B731]">
                <span className="h-2 w-2 rounded-full bg-[#F5B731]" />
                Users
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#10B981]">
                <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                Speed (ms)
              </span>
              <span className={`${PILL_BASE} ${getPillToneClass("muted")}`}>
                {chartSvg.statusLabel}
              </span>
            </div>
          </div>

          <div className="mt-3.5 overflow-x-auto rounded-xl border border-[#472847]/70 bg-[#101316]/70 p-2.5">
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
                    stroke="#472847"
                    strokeOpacity={0.7}
                    strokeDasharray="3 3"
                  />
                );
              })}

              {chartSvg.userPath && (
                <path
                  d={chartSvg.userPath}
                  fill="none"
                  stroke="#F5B731"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {chartSvg.speedPath && (
                <path
                  d={chartSvg.speedPath}
                  fill="none"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {chartSvg.userCoords.map((c, idx) => (
                <g key={idx}>
                  <circle cx={c.x} cy={c.y} r={3.5} fill="#F5B731" />
                  <text
                    x={c.x}
                    y={chartSvg.height - 2}
                    textAnchor="middle"
                    fontSize="9"
                    fill="#C4B8CC"
                    style={{ fontVariantNumeric: "tabular-nums" }}
                  >
                    {c.label}
                  </text>
                </g>
              ))}
              {chartSvg.speedCoords.map((c, idx) => (
                <circle key={idx} cx={c.x} cy={c.y} r={3} fill="#10B981" />
              ))}
            </svg>
          </div>

          <div className="mt-2 flex items-center justify-between text-[11px] text-[#C4B8CC] tabular-nums">
            <span>Max Users Scale: {chartSvg.maxUsers.toLocaleString("en-IN")}</span>
            <span>Max Speed Scale: {chartSvg.maxMs.toLocaleString("en-IN")} ms</span>
          </div>
        </div>

        <div className="space-y-4 xl:col-span-5">
          <div className="rounded-2xl border border-[#472847] bg-[#241624] p-4 shadow-[0_10px_28px_rgba(16,19,22,0.28)] sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold tracking-tight text-[#F8F6FA]">
                24h Peak Traffic Heatmap
              </h3>
              <span className={`${PILL_BASE} tabular-nums ${getPillToneClass("info")}`}>
                Peak {String(analytics.peakHour).padStart(2, "0")}:00
              </span>
            </div>
            <div className="mt-3.5 flex h-16 items-end gap-1 rounded-xl border border-[#472847]/70 bg-[#101316]/65 p-2">
              {analytics.hourlyCounts.map((cnt, hr) => {
                const hPct = Math.max(
                  10,
                  Math.round((cnt / analytics.maxHourVal) * 100)
                );
                const isPeak = cnt > 0 && hr === analytics.peakHour;
                return (
                  <div
                    key={hr}
                    title={`${String(hr).padStart(2, "0")}:00 — ${cnt} visits`}
                    className={`flex-1 rounded-t-sm transition ${
                      isPeak
                        ? "bg-[#F5B731]"
                        : cnt > 0
                          ? "bg-[#10B981]/65"
                          : "bg-[#472847]/60"
                    }`}
                    style={{ height: `${cnt > 0 ? hPct : 12}%` }}
                  />
                );
              })}
            </div>
            <div className="mt-1.5 flex justify-between text-[10px] text-[#C4B8CC] tabular-nums">
              <span>00h</span>
              <span>06h</span>
              <span>12h</span>
              <span>18h</span>
              <span>23h</span>
            </div>
          </div>

          <div className="rounded-2xl border border-[#472847] bg-[#241624] p-4 shadow-[0_10px_28px_rgba(16,19,22,0.28)] sm:p-5">
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#F8F6FA]">
                <Smartphone className="h-3.5 w-3.5 text-[#F5B731]" />
                Mobile {analytics.mobilePct}%
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[#F8F6FA]">
                <Monitor className="h-3.5 w-3.5 text-[#10B981]" />
                Desktop {analytics.desktopPct}%
              </span>
            </div>
            <div className="mt-2.5 flex h-2 overflow-hidden rounded-full border border-[#472847] bg-[#101316]">
              <div
                className="bg-[#F5B731] transition-all"
                style={{ width: `${analytics.mobilePct}%` }}
              />
              <div
                className="bg-[#10B981] transition-all"
                style={{ width: `${analytics.desktopPct}%` }}
              />
            </div>

            <div className="mt-3.5 grid grid-cols-4 gap-2 text-center">
              {funnelSteps.map((st) => {
                const pct = Math.min(
                  100,
                  Math.round((st.count / funnelBase) * 100)
                );
                return (
                  <div
                    key={st.label}
                    className="rounded-xl border border-[#472847] bg-[#101316]/80 px-1.5 py-2"
                  >
                    <p className="text-[10px] font-medium text-[#C4B8CC]">
                      {st.label}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-[#F8F6FA] tabular-nums">
                      {st.count.toLocaleString("en-IN")}
                    </p>
                    <p className="text-[10px] font-medium text-[#10B981] tabular-nums">
                      {pct}%
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Quick Store Controls + Festival Countdown & Stock Risk + Pending UTR Aging */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-[#472847] bg-[#241624] p-4 shadow-[0_10px_28px_rgba(16,19,22,0.28)] sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold tracking-tight text-[#F8F6FA]">
              <Wrench className="h-4 w-4 text-[#C4B8CC]" />
              Quick Store Controls
            </h3>
            {controlsSavedMsg && (
              <span className={`${PILL_BASE} ${getPillToneClass(controlsSavedMsg === "Save failed" ? "critical" : "pass")}`}>
                {controlsSavedMsg}
              </span>
            )}
          </div>

          <div className="mt-3.5 space-y-2.5">
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#472847] bg-[#2E1A2E]/75 px-3 py-2.5 text-xs transition hover:border-[#C4B8CC]/40">
              <span className="font-medium text-[#F8F6FA]">
                Maintenance / Coming Soon
              </span>
              <input
                type="checkbox"
                checked={controls.maintenanceMode}
                onChange={(e) =>
                  saveControls({ ...controls, maintenanceMode: e.target.checked })
                }
                className="h-4 w-4 cursor-pointer accent-[#F5B731]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#472847] bg-[#2E1A2E]/75 px-3 py-2.5 text-xs transition hover:border-[#C4B8CC]/40">
              <span className="font-medium text-[#F8F6FA]">
                Cash on Delivery (COD)
              </span>
              <input
                type="checkbox"
                checked={controls.codEnabled}
                onChange={(e) =>
                  saveControls({ ...controls, codEnabled: e.target.checked })
                }
                className="h-4 w-4 cursor-pointer accent-[#10B981]"
              />
            </label>

            <div className="rounded-xl border border-[#472847] bg-[#2E1A2E]/75 p-3">
              <div className="mb-2 flex items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#C4B8CC]">
                  <Megaphone className="h-3.5 w-3.5 text-[#F5B731]" />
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
                  className="h-3.5 w-3.5 cursor-pointer accent-[#10B981]"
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
                  style={{
                    backgroundColor: "#101316",
                    color: "#F8F6FA",
                    borderColor: "#472847",
                  }}
                  className="min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-xs outline-none transition focus:border-[#F5B731]"
                />
                <button
                  type="button"
                  disabled={savingControls}
                  onClick={() => saveControls(controls)}
                  aria-label="Save announcement banner"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#472847] bg-[#101316] px-2.5 py-1.5 text-xs font-medium text-[#F8F6FA] transition hover:border-[#F5B731]/50 hover:text-[#F5B731] disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#472847] bg-[#241624] p-4 shadow-[0_10px_28px_rgba(16,19,22,0.28)] sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold tracking-tight text-[#F8F6FA]">
              <Timer className="h-4 w-4 text-[#F5B731]" />
              Festival Countdown &amp; Stock
            </h3>
            {onOpenProducts && (
              <button
                type="button"
                onClick={onOpenProducts}
                className="cursor-pointer text-[11px] font-medium text-[#F5B731] hover:underline"
              >
                Manage
              </button>
            )}
          </div>

          <div className="mt-3.5 rounded-xl border border-[#472847] bg-[#101316]/80 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#C4B8CC]">
              Next Major Festival
            </p>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="text-base font-semibold tracking-tight text-[#F8F6FA]">
                {festival ? festival.name : "—"}
              </span>
              <span className={`${PILL_BASE} tabular-nums ${getPillToneClass("pass")}`}>
                {festival ? `${festival.days} days` : "—"}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-[#C4B8CC] tabular-nums">
              {festival ? festival.dateLabel : "Calculating date…"}
            </p>
          </div>

          <div className="mt-3 space-y-1.5">
            {opsAlerts.outOfStock.length === 0 &&
            opsAlerts.lowStock.length === 0 ? (
              <div className="rounded-xl border border-[#10B981]/25 bg-[#10B981]/10 px-3 py-2 text-xs text-[#10B981]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  Inventory looks healthy across active products
                </span>
              </div>
            ) : (
              <>
                {opsAlerts.outOfStock.slice(0, 3).map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-300"
                  >
                    <span className="truncate">{item.name}</span>
                    <span className={`${PILL_BASE} ${getPillToneClass("critical")}`}>
                      OUT
                    </span>
                  </div>
                ))}
                {opsAlerts.lowStock.slice(0, 3).map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#F5B731]/25 bg-[#F5B731]/10 px-2.5 py-1.5 text-xs text-[#F5B731]"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                      <Package className="h-3 w-3 shrink-0" />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="ml-2 shrink-0 font-semibold tabular-nums">
                      {item.stock} left
                    </span>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[#472847] bg-[#241624] p-4 shadow-[0_10px_28px_rgba(16,19,22,0.28)] sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold tracking-tight text-[#F8F6FA]">
              <Clock className="h-4 w-4 text-[#F5B731]" />
              Pending UTR Aging Alerts
            </h3>
            {onOpenOrders && (
              <button
                type="button"
                onClick={onOpenOrders}
                className="cursor-pointer text-[11px] font-medium text-[#F5B731] hover:underline"
              >
                All Orders
              </button>
            )}
          </div>

          <div className="mt-3.5 space-y-2">
            {opsAlerts.agingUtrs.length === 0 ? (
              <div className="rounded-xl border border-[#10B981]/25 bg-[#10B981]/10 p-3 text-xs text-[#10B981]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Zero delayed UTR verifications right now
                </span>
              </div>
            ) : (
              opsAlerts.agingUtrs.slice(0, 3).map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#F5B731]/30 bg-[#F5B731]/10 p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[#F8F6FA] tabular-nums">
                      {u.customerName} · ₹{Math.round(u.amount).toLocaleString("en-IN")}
                    </p>
                    <p className="mt-0.5 text-[10px] text-[#F5B731] tabular-nums">
                      <AlertTriangle className="mr-1 inline h-3 w-3" />
                      Pending{" "}
                      {u.ageMin >= 60 ? `${Math.floor(u.ageMin / 60)}h+` : "now"}
                    </p>
                  </div>
                  {u.waPhone && (
                    <a
                      href={`https://wa.me/${u.waPhone}?text=${encodeURIComponent(
                        `Hi ${u.customerName}, thank you for ordering from LENKA STORES (₹${Math.round(u.amount).toLocaleString("en-IN")}). We are verifying your UTR payment — please share the screenshot if needed.`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#10B981] px-2.5 py-1 text-[11px] font-semibold text-[#101316] transition hover:brightness-105"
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
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#472847] bg-[#2E1A2E] px-3 py-2 text-xs font-medium text-[#F8F6FA] transition hover:border-[#C4B8CC]/50 hover:bg-[#101316]"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#C4B8CC]" />
              Test Live Checkout Flow
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
