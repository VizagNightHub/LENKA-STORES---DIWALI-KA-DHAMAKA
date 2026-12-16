"use client";

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  User,
} from "firebase/auth";
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
} from "firebase/firestore";
import {
  Eye,
  EyeOff,
  LogOut,
  Megaphone,
  MessageSquare,
  PackageCheck,
  ShoppingBag,
  Tag,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AdminStats } from "@/components/admin/AdminStats";
import { AdsManager } from "@/components/admin/AdsManager";
import { CatalogManager } from "@/components/admin/CatalogManager";
import { CouponsAndCharges } from "@/components/admin/CouponsAndCharges";
import { CustomersManager } from "@/components/admin/CustomersManager";
import { FeedbackManager } from "@/components/admin/FeedbackManager";
import MagicBento, { type MagicBentoItem } from "@/components/admin/MagicBento";
import { OrderRecord, OrdersManager } from "@/components/admin/OrdersManager";
import { auth, db } from "@/lib/firebase";

interface CategoryEntry {
  name?: string;
  slug?: string;
  active?: boolean;
}

const DEFAULT_CATEGORIES: Record<string, CategoryEntry> = {
  "diwali-ka-dhamaka": {
    name: "Diwali Ka Dhamaka",
    slug: "diwali-ka-dhamaka",
    active: true,
  },
  "fashion-wear": { name: "Fashion Wear", slug: "fashion-wear", active: true },
  electronics: { name: "Electronics", slug: "electronics", active: true },
  "new-launch": { name: "New Launch", slug: "new-launch", active: true },
};

function toMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === "number") return val;
  if (typeof val === "object" && val !== null) {
    const obj = val as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === "function") return obj.toMillis();
    if (typeof obj.seconds === "number") return obj.seconds * 1000;
  }
  return 0;
}

export default function AdminDashboardPage() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [tab, setTab] = useState<
    "orders" | "products" | "ads" | "coupons" | "customers" | "feedback"
  >("orders");
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [showBento, setShowBento] = useState(true);

  // Live store counts
  const [productsStats, setProductsStats] = useState({
    total: 0,
    hidden: 0,
    outOfStock: 0,
  });
  const [categoriesMap, setCategoriesMap] =
    useState<Record<string, CategoryEntry>>(DEFAULT_CATEGORIES);
  const [togglingCat, setTogglingCat] = useState<string | null>(null);
  const [adsCount, setAdsCount] = useState({ total: 0, active: 0 });
  const [couponsCount, setCouponsCount] = useState({ total: 0, active: 0 });
  const [customersCount, setCustomersCount] = useState(0);
  const [feedbackCount, setFeedbackCount] = useState(0);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      if (u && u.email?.endsWith("@users.lenkastore.in")) {
        setUser(null);
      } else {
        setUser(u);
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) return;

    const unsubOrders = onSnapshot(
      query(collection(db, "orders"), orderBy("createdAt", "desc")),
      (snap) => {
        setOrders(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<OrderRecord, "id">),
          }))
        );
      }
    );

    const unsubProducts = onSnapshot(collection(db, "products"), (snap) => {
      let hidden = 0;
      let outOfStock = 0;
      snap.docs.forEach((d) => {
        const data = d.data() as {
          active?: boolean;
          stock?: number;
          variants?: { stock?: number }[];
        };
        if (data.active === false) hidden++;
        if (Array.isArray(data.variants) && data.variants.length > 0) {
          const sum = data.variants.reduce((s, v) => s + (Number(v.stock) || 0), 0);
          if (sum <= 0) outOfStock++;
        } else if (typeof data.stock === "number" && data.stock <= 0) {
          outOfStock++;
        }
      });
      setProductsStats({ total: snap.size, hidden, outOfStock });
    });

    const unsubCategories = onSnapshot(doc(db, "stats", "categories"), (snap) => {
      if (snap.exists()) {
        const items = snap.data()?.items as
          | Record<string, CategoryEntry>
          | undefined;
        if (items && Object.keys(items).length > 0) {
          setCategoriesMap({ ...DEFAULT_CATEGORIES, ...items });
        }
      }
    });

    const unsubAds = onSnapshot(collection(db, "ads"), (snap) => {
      const active = snap.docs.filter((d) => d.data()?.active !== false).length;
      setAdsCount({ total: snap.size, active });
    });

    const unsubCoupons = onSnapshot(collection(db, "coupons"), (snap) => {
      const active = snap.docs.filter((d) => d.data()?.active !== false).length;
      setCouponsCount({ total: snap.size, active });
    });

    const unsubCustomers = onSnapshot(collection(db, "customers"), (snap) => {
      setCustomersCount(snap.size);
    });

    const unsubFeedback = onSnapshot(collection(db, "feedback"), (snap) => {
      setFeedbackCount(snap.size);
    });

    return () => {
      unsubOrders();
      unsubProducts();
      unsubCategories();
      unsubAds();
      unsubCoupons();
      unsubCustomers();
      unsubFeedback();
    };
  }, [user]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    if (email.trim().toLowerCase().endsWith("@users.lenkastore.in")) {
      setAuthError("Customer accounts cannot access Admin.");
      return;
    }
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch {
      setAuthError("Invalid admin credentials.");
    }
  };

  const toggleCategory = async (
    e: React.MouseEvent,
    key: string,
    entry: CategoryEntry
  ) => {
    e.stopPropagation();
    if (togglingCat) return;
    setTogglingCat(key);
    try {
      const nextActive = entry.active === false;
      await setDoc(
        doc(db, "stats", "categories"),
        {
          items: {
            ...categoriesMap,
            [key]: {
              ...entry,
              name: entry.name || key,
              slug: entry.slug || key,
              active: nextActive,
            },
          },
        },
        { merge: true }
      );
    } finally {
      setTogglingCat(null);
    }
  };

  const paidOrders = orders.filter(
    (o) =>
      o.status === "CONFIRMED" ||
      o.status === "DISPATCHED" ||
      o.status === "IN_TRANSIT" ||
      o.status === "COMPLETED"
  );
  const confirmedCount = orders.filter((o) => o.status === "CONFIRMED").length;
  const transitCount = orders.filter(
    (o) => o.status === "DISPATCHED" || o.status === "IN_TRANSIT"
  ).length;
  const completedOrders = orders.filter((o) => o.status === "COMPLETED");
  const pendingOrders = orders.filter(
    (o) => !o.status || o.status === "PENDING_VERIFICATION"
  );
  const collectedCash = paidOrders.reduce(
    (sum, o) => sum + (Number(o.totalAmount) || 0),
    0
  );
  const pendingCash = pendingOrders.reduce(
    (sum, o) => sum + (Number(o.totalAmount) || 0),
    0
  );

  // Real last 7 days revenue bars from Firestore orders
  const last7Days = useMemo(() => {
    const now = new Date();
    const days: { label: string; amount: number; count: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const start = d.getTime();
      const end = start + 86400000;
      const dayOrders = orders.filter((o) => {
        const ms = toMs((o as unknown as { createdAt?: unknown }).createdAt);
        return ms >= start && ms < end;
      });
      const amount = dayOrders.reduce(
        (s, o) => s + (Number(o.totalAmount) || 0),
        0
      );
      days.push({
        label: d.toLocaleDateString("en-IN", { weekday: "narrow" }),
        amount,
        count: dayOrders.length,
      });
    }
    return days;
  }, [orders]);

  const maxDayAmount = Math.max(1, ...last7Days.map((d) => d.amount));

  const bentoItems: MagicBentoItem[] = useMemo(
    () => [
      {
        id: "revenue-live",
        title: "Collected Revenue",
        description: `${paidOrders.length} verified paid orders`,
        visual: (
          <div className="flex h-full flex-col justify-between">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xl font-bold text-[#F8F6FA]">
                ₹{collectedCash.toLocaleString("en-IN")}
              </span>
              <span className="rounded-full border border-[#472847] bg-[#101316]/80 px-2 py-0.5 text-[10px] font-semibold text-[#C4B8CC]">
                LIVE
              </span>
            </div>
            <div className="mt-2 space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-[#D8CEE0]">
                <span>Pending UTR</span>
                <span className="font-semibold text-[#FFD54A]">
                  ₹{pendingCash.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#D8CEE0]">
                <span>Completed</span>
                <span className="font-semibold text-emerald-400">
                  {completedOrders.length} orders
                </span>
              </div>
            </div>
          </div>
        ),
        onClick: () => setTab("orders"),
      },
      {
        id: "orders-7d",
        title: "Last 7 Days Orders",
        description: `${orders.length} total · ${pendingOrders.length} pending`,
        visual: (
          <div className="flex h-full flex-col justify-between">
            <div className="flex items-baseline justify-between">
              <span className="text-lg font-bold text-[#F8F6FA]">
                {orders.length} Orders
              </span>
              <span className="text-[11px] text-[#C4B8CC]">7D Flow</span>
            </div>
            <div className="mt-2 flex h-14 items-end gap-1.5">
              {last7Days.map((day, i) => {
                const pct =
                  day.amount > 0
                    ? Math.max(18, Math.round((day.amount / maxDayAmount) * 100))
                    : 8;
                return (
                  <div
                    key={i}
                    title={`₹${day.amount.toLocaleString("en-IN")} (${day.count})`}
                    className="flex flex-1 flex-col items-center gap-1"
                  >
                    <div
                      className={`w-full rounded-t ${
                        day.amount > 0 ? "bg-[#C4B8CC]" : "bg-[#472847]/60"
                      }`}
                      style={{ height: `${pct}%` }}
                    />
                    <span className="text-[9px] text-[#C4B8CC]">{day.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ),
        onClick: () => setTab("orders"),
      },
      {
        id: "categories-visibility",
        title: "Category Hide / Unhide",
        description: "Tap any switch to show or hide live on storefront",
        colSpan: 2,
        rowSpan: 2,
        visual: (
          <div className="flex h-full flex-col justify-center gap-2">
            {Object.entries(categoriesMap).map(([key, entry]) => {
              const isOn = entry.active !== false;
              return (
                <div
                  key={key}
                  className="flex items-center justify-between rounded-xl border border-[#472847] bg-[#101316]/75 px-3 py-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isOn ? (
                      <Eye className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                    )}
                    <span className="truncate text-xs font-semibold text-[#F8F6FA]">
                      {entry.name || key}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={togglingCat === key}
                    onClick={(e) => toggleCategory(e, key, entry)}
                    className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[10px] font-bold transition ${
                      isOn
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                        : "bg-zinc-800 text-zinc-400 border border-zinc-700"
                    }`}
                  >
                    {togglingCat === key ? "..." : isOn ? "LIVE ON" : "HIDDEN"}
                  </button>
                </div>
              );
            })}
          </div>
        ),
        onClick: () => setTab("products"),
      },
      {
        id: "order-pipeline",
        title: "Live Order Pipeline",
        description: `${pendingOrders.length} awaiting UTR check · ${transitCount} in transit`,
        colSpan: 2,
        rowSpan: 2,
        visual: (
          <div className="flex h-full flex-col justify-center gap-2">
            {[
              {
                label: "Pending UTR Verification",
                count: pendingOrders.length,
                tone: "text-[#FFD54A] border-[#FFD54A]/30 bg-[#FFD54A]/10",
              },
              {
                label: "Confirmed & Packing",
                count: confirmedCount,
                tone: "text-sky-300 border-sky-400/30 bg-sky-400/10",
              },
              {
                label: "Dispatched / In Transit",
                count: transitCount,
                tone: "text-purple-300 border-purple-400/30 bg-purple-400/10",
              },
              {
                label: "Completed Delivered",
                count: completedOrders.length,
                tone: "text-emerald-300 border-emerald-400/30 bg-emerald-400/10",
              },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between rounded-xl border border-[#472847] bg-[#101316]/75 px-3 py-2"
              >
                <span className="text-xs font-medium text-[#D8CEE0]">
                  {row.label}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${row.tone}`}
                >
                  {row.count}
                </span>
              </div>
            ))}
          </div>
        ),
        onClick: () => setTab("orders"),
      },
      {
        id: "catalog-promos",
        title: "Products, Ads & Coupons",
        description: `${productsStats.hidden} hidden · ${productsStats.outOfStock} out of stock`,
        visual: (
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl border border-[#472847] bg-[#101316]/75 p-2">
              <p className="text-[10px] text-[#C4B8CC]">Products</p>
              <p className="text-base font-bold text-[#F8F6FA]">
                {productsStats.total}
              </p>
            </div>
            <div className="rounded-xl border border-[#472847] bg-[#101316]/75 p-2">
              <p className="text-[10px] text-[#C4B8CC]">Hidden</p>
              <p className="text-base font-bold text-amber-300">
                {productsStats.hidden}
              </p>
            </div>
            <div className="rounded-xl border border-[#472847] bg-[#101316]/75 p-2">
              <p className="text-[10px] text-[#C4B8CC]">Active Ads</p>
              <p className="text-base font-bold text-[#F8F6FA]">
                {adsCount.active}/{adsCount.total}
              </p>
            </div>
            <div className="rounded-xl border border-[#472847] bg-[#101316]/75 p-2">
              <p className="text-[10px] text-[#C4B8CC]">Coupons</p>
              <p className="text-base font-bold text-[#F8F6FA]">
                {couponsCount.active}/{couponsCount.total}
              </p>
            </div>
          </div>
        ),
        onClick: () => setTab("products"),
      },
      {
        id: "customers-feedback",
        title: "Customers & Feedback",
        description: "Live registered users & store reviews",
        visual: (
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl border border-[#472847] bg-[#101316]/75 p-2.5">
              <p className="text-[10px] text-[#C4B8CC]">Customers</p>
              <p className="mt-0.5 text-lg font-bold text-[#F8F6FA]">
                {customersCount}
              </p>
            </div>
            <div className="rounded-xl border border-[#472847] bg-[#101316]/75 p-2.5">
              <p className="text-[10px] text-[#C4B8CC]">Feedback</p>
              <p className="mt-0.5 text-lg font-bold text-[#F8F6FA]">
                {feedbackCount}
              </p>
            </div>
          </div>
        ),
        onClick: () => setTab("customers"),
      },
    ],
    [
      paidOrders.length,
      collectedCash,
      pendingCash,
      completedOrders.length,
      orders.length,
      pendingOrders.length,
      last7Days,
      maxDayAmount,
      categoriesMap,
      togglingCat,
      transitCount,
      confirmedCount,
      productsStats,
      adsCount,
      couponsCount,
      customersCount,
      feedbackCount,
    ]
  );

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090b] text-white">
        Loading...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090b] px-4 text-white">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm space-y-4 rounded-2xl border border-white/10 bg-zinc-900/80 p-6"
        >
          <p className="text-xs font-semibold uppercase tracking-widest text-[#FFD54A]">
            Private Operations
          </p>
          <h1 className="text-xl font-bold">LENKA D-27 Admin</h1>
          {authError && <p className="text-xs text-red-400">{authError}</p>}
          <input
            type="email"
            placeholder="Admin Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full rounded-xl border border-white/15 bg-black/50 px-4 py-3 text-sm outline-none focus:border-[#FFD54A]"
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="w-full rounded-xl border border-white/15 bg-black/50 px-4 py-3 text-sm outline-none focus:border-[#FFD54A]"
          />
          <button
            type="submit"
            className="w-full cursor-pointer rounded-xl bg-[#FFD54A] py-3 text-sm font-bold text-black hover:bg-[#ffdf70]"
          >
            Sign In
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090b] px-4 py-8 text-white sm:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#FFD54A]">
              Private Operations
            </p>
            <h1 className="text-2xl font-bold tracking-tight">LENKA D-27 Admin</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowBento((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-300 transition hover:bg-zinc-800"
            >
              {showBento ? "Hide Bento" : "Show Bento"}
            </button>
            <button
              onClick={() => setTab("orders")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
                tab === "orders"
                  ? "bg-[#FFD54A] text-black"
                  : "border border-white/15 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              Orders ({orders.length})
            </button>
            <button
              onClick={() => setTab("products")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
                tab === "products"
                  ? "bg-[#FFD54A] text-black"
                  : "border border-white/15 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
              }`}
            >
              <PackageCheck className="h-3.5 w-3.5" />
              Products ({productsStats.total})
            </button>
            <button
              onClick={() => setTab("ads")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
                tab === "ads"
                  ? "bg-[#FFD54A] text-black"
                  : "border border-white/15 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
              }`}
            >
              <Megaphone className="h-3.5 w-3.5" />
              Ads ({adsCount.active})
            </button>
            <button
              onClick={() => setTab("coupons")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
                tab === "coupons"
                  ? "bg-[#FFD54A] text-black"
                  : "border border-white/15 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
              }`}
            >
              <Tag className="h-3.5 w-3.5" />
              Coupons ({couponsCount.active})
            </button>
            <button
              onClick={() => setTab("customers")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
                tab === "customers"
                  ? "bg-[#FFD54A] text-black"
                  : "border border-white/15 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Customers ({customersCount})
            </button>
            <button
              onClick={() => setTab("feedback")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
                tab === "feedback"
                  ? "bg-[#FFD54A] text-black"
                  : "border border-white/15 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Feedback ({feedbackCount})
            </button>
            <button
              onClick={() => signOut(auth)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-zinc-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {showBento && (
          <div className="mt-6">
            <MagicBento
              items={bentoItems}
              columns={4}
              rowHeight={195}
              gap={12}
              radius={20}
              enableBorderGlow
              enableSpotlight
              spotlightRadius={300}
              clickEffect
              enableStars={false}
              particleCount={24}
              enableTilt={false}
              enableMagnetism={false}
              textAutoHide
              intro
            />
          </div>
        )}

        <AdminStats
          showOrderStats={tab === "orders"}
          totalOrders={orders.length}
          paidCount={paidOrders.length}
          completedCount={completedOrders.length}
          collectedCash={collectedCash}
          pendingCash={pendingCash}
        />

        {tab === "orders" && <OrdersManager orders={orders} />}
        {tab === "products" && <CatalogManager />}
        {tab === "ads" && <AdsManager />}
        {tab === "coupons" && <CouponsAndCharges />}
        {tab === "customers" && <CustomersManager />}
        {tab === "feedback" && <FeedbackManager />}
      </div>
    </div>
  );
}
