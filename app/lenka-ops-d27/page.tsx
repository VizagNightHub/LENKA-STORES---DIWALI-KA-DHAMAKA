"use client";

import { MissedSalesRadar } from "@/components/admin/MissedSalesRadar";
import { GaniAssistant } from "@/components/gani/GaniAssistant";
import { PaymentSheets } from "@/components/admin/PaymentSheets";
import { FestivalCampaignKit } from "@/components/admin/FestivalCampaignKit";
import { ProfitAndPackingSlip } from "@/components/admin/ProfitAndPackingSlip";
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
import { Eye, EyeOff, Menu, Moon, Sun } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AdminSidebar, type AdminTab } from "@/components/admin/AdminSidebar";
import { AdminStats } from "@/components/admin/AdminStats";
import { AdsManager } from "@/components/admin/AdsManager";
import { CatalogManager } from "@/components/admin/CatalogManager";
import { CouponsAndCharges } from "@/components/admin/CouponsAndCharges";
import { CustomersManager } from "@/components/admin/CustomersManager";
import { FeedbackManager } from "@/components/admin/FeedbackManager";
import MagicBento, { type MagicBentoItem } from "@/components/admin/MagicBento";
import { OrderRecord, OrdersManager } from "@/components/admin/OrdersManager";
import { auth, db } from "@/lib/firebase";
import { AdminWelcome } from "@/components/admin/AdminWelcome";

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

const TAB_TITLES: Record<AdminTab, { title: string; subtitle: string }> = {
  orders: {
    title: "Orders & Fulfillment",
    subtitle: "Verify UTR payments, pack orders, and track delivery status.",
  },
  products: {
    title: "Products & 3D Catalog",
    subtitle: "Add products, upload 3D (.glb) models, manage stock & categories.",
  },
  ads: {
    title: "Website Ads & Banners",
    subtitle: "Launch main banners, sliders, tickers, popups & video ads.",
  },
  coupons: {
    title: "Coupons & Charges",
    subtitle: "Create discount codes and adjust delivery/platform charges.",
  },
  customers: {
    title: "Registered Customers",
    subtitle: "View live customer profiles and order history.",
  },
  feedback: {
    title: "Customer Feedback",
    subtitle: "Read store feedback, ratings, and shopper messages.",
  },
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
  const [darkMode, setDarkMode] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [tab, setTab] = useState<AdminTab>("orders");
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [showBento, setShowBento] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [enteredDashboard, setEnteredDashboard] = useState(false);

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

  // Remember Boss's Light / Dark choice
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("lenka_admin_theme");
      if (saved === "dark") setDarkMode(true);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleTheme = () => {
    setDarkMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("lenka_admin_theme", next ? "dark" : "light");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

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
          const sum = data.variants.reduce(
            (s, v) => s + (Number(v.stock) || 0),
            0
          );
          if (sum <= 0) outOfStock++;
        } else if (typeof data.stock === "number" && data.stock <= 0) {
          outOfStock++;
        }
      });
      setProductsStats({ total: snap.size, hidden, outOfStock });
    });

    const unsubCategories = onSnapshot(
      doc(db, "stats", "categories"),
      (snap) => {
        if (snap.exists()) {
          const items = snap.data()?.items as
            | Record<string, CategoryEntry>
            | undefined;
          if (items && Object.keys(items).length > 0) {
            setCategoriesMap({ ...DEFAULT_CATEGORIES, ...items });
          }
        }
      }
    );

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
              <span className="text-xl font-bold text-[#111827]">
                ₹{collectedCash.toLocaleString("en-IN")}
              </span>
              <span className="rounded-full border border-[#1F2937] bg-[#F9FAFB] px-2 py-0.5 text-[10px] font-semibold text-[#374151]">
                LIVE
              </span>
            </div>
            <div className="mt-2 space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-[#4B5563]">
                <span>Pending UTR</span>
                <span className="font-semibold text-[#D97706]">
                  ₹{pendingCash.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#4B5563]">
                <span>Completed</span>
                <span className="font-semibold text-[#16A34A]">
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
              <span className="text-lg font-bold text-[#111827]">
                {orders.length} Orders
              </span>
              <span className="text-[11px] text-[#6B7280]">7D Flow</span>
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
                        day.amount > 0 ? "bg-[#2563EB]" : "bg-[#D1D5DB]"
                      }`}
                      style={{ height: `${pct}%` }}
                    />
                    <span className="text-[9px] text-[#6B7280]">{day.label}</span>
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
                  className="flex items-center justify-between rounded-xl border border-[#1F2937] bg-[#F9FAFB] px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {isOn ? (
                      <Eye className="h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
                    )}
                    <span className="truncate text-xs font-semibold text-[#111827]">
                      {entry.name || key}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={togglingCat === key}
                    onClick={(e) => toggleCategory(e, key, entry)}
                    className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[10px] font-bold transition ${
                      isOn
                        ? "border border-[#16A34A]/40 bg-[#DCFCE7] text-[#16A34A]"
                        : "border border-[#9CA3AF] bg-[#F3F4F6] text-[#4B5563]"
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
                tone: "border-[#D97706]/50 bg-[#FEF3C7] text-[#B45309]",
              },
              {
                label: "Confirmed & Packing",
                count: confirmedCount,
                tone: "border-[#2563EB]/50 bg-[#EFF6FF] text-[#1D4ED8]",
              },
              {
                label: "Dispatched / In Transit",
                count: transitCount,
                tone: "border-[#7C3AED]/50 bg-[#F5F3FF] text-[#6D28D9]",
              },
              {
                label: "Completed Delivered",
                count: completedOrders.length,
                tone: "border-[#16A34A]/50 bg-[#DCFCE7] text-[#15803D]",
              },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between rounded-xl border border-[#1F2937] bg-[#F9FAFB] px-3 py-2"
              >
                <span className="text-xs font-medium text-[#1F2937]">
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
            <div className="rounded-xl border border-[#1F2937] bg-[#F9FAFB] p-2">
              <p className="text-[10px] text-[#6B7280]">Products</p>
              <p className="text-base font-bold text-[#111827]">
                {productsStats.total}
              </p>
            </div>
            <div className="rounded-xl border border-[#1F2937] bg-[#F9FAFB] p-2">
              <p className="text-[10px] text-[#6B7280]">Hidden</p>
              <p className="text-base font-bold text-[#D97706]">
                {productsStats.hidden}
              </p>
            </div>
            <div className="rounded-xl border border-[#1F2937] bg-[#F9FAFB] p-2">
              <p className="text-[10px] text-[#6B7280]">Active Ads</p>
              <p className="text-base font-bold text-[#111827]">
                {adsCount.active}/{adsCount.total}
              </p>
            </div>
            <div className="rounded-xl border border-[#1F2937] bg-[#F9FAFB] p-2">
              <p className="text-[10px] text-[#6B7280]">Coupons</p>
              <p className="text-base font-bold text-[#111827]">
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
            <div className="rounded-xl border border-[#1F2937] bg-[#F9FAFB] p-2.5">
              <p className="text-[10px] text-[#6B7280]">Customers</p>
              <p className="mt-0.5 text-lg font-bold text-[#111827]">
                {customersCount}
              </p>
            </div>
            <div className="rounded-xl border border-[#1F2937] bg-[#F9FAFB] p-2.5">
              <p className="text-[10px] text-[#6B7280]">Feedback</p>
              <p className="mt-0.5 text-lg font-bold text-[#111827]">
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
      <div className="flex min-h-screen items-center justify-center bg-[#ECEEF2] text-[#111827]">
        Loading...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#ECEEF2] px-4 text-[#111827]">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm space-y-4 rounded-2xl border-2 border-[#1F2937] bg-white p-6 shadow-sm"
        >
          <p className="text-xs font-semibold uppercase tracking-widest text-[#2563EB]">
            Private Operations
          </p>
          <h1 className="text-xl font-bold text-[#111827]">
            LENKA STORES Admin
          </h1>
          {authError && <p className="text-xs text-[#DC2626]">{authError}</p>}
          <input
            type="email"
            placeholder="Admin Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full rounded-xl border border-[#1F2937] bg-[#F9FAFB] px-4 py-3 text-sm text-[#111827] outline-none focus:border-[#2563EB]"
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="w-full rounded-xl border border-[#1F2937] bg-[#F9FAFB] px-4 py-3 text-sm text-[#111827] outline-none focus:border-[#2563EB]"
          />
          <button
            type="submit"
            className="w-full cursor-pointer rounded-xl bg-[#111827] py-3 text-sm font-semibold text-white hover:bg-[#1F2937]"
          >
            Sign In
          </button>
        </form>
      </div>
    );
  }

  const currentHeader = TAB_TITLES[tab];
  if (!enteredDashboard) {
    return <AdminWelcome onEnter={() => setEnteredDashboard(true)} />;
  }

  return (
    <div
      className={`${
        darkMode
          ? "lenka-admin-dark bg-[#0B0D10] text-[#F3F4F6]"
          : "lenka-admin-light bg-[#ECEEF2] text-[#111827]"
      } min-h-screen transition-colors duration-200`}
    >
      <AdminSidebar
        activeTab={tab}
        onSelectTab={setTab}
        counts={{
          orders: orders.length,
          pendingOrders: pendingOrders.length,
          products: productsStats.total,
          ads: adsCount.active,
          coupons: couponsCount.active,
          customers: customersCount,
          feedback: feedbackCount,
        }}
        showBento={showBento}
        onToggleBento={() => setShowBento((v) => !v)}
        onSignOut={() => {
          setEnteredDashboard(false);
          signOut(auth);
        }}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        adminEmail={user.email}
      />

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b-2 border-[#1F2937] bg-white/95 px-4 py-3.5 backdrop-blur-xl sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#1F2937] bg-white text-[#111827] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold tracking-tight text-[#111827] sm:text-lg">
                {currentHeader.title}
              </h2>
              <p className="hidden truncate text-xs text-[#6B7280] sm:block">
                {currentHeader.subtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex cursor-pointer items-center gap-1.5 rounded-full border border-[#1F2937] bg-white px-3 py-1 text-[11px] font-semibold text-[#111827] transition hover:bg-[#F3F4F6]"
            >
              {darkMode ? <Sun size={13} /> : <Moon size={13} />}
              {darkMode ? "Light" : "Dark"}
            </button>
            <span className="shrink-0 rounded-full border border-[#16A34A]/50 bg-[#DCFCE7] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#16A34A]">
              ● Live Sync
            </span>
          </div>
        </header>

        <main className="w-full space-y-6 px-4 py-6 sm:px-6 lg:px-8">
          {showBento && (
            <section>
              <MagicBento
                items={bentoItems}
                columns={4}
                rowHeight={195}
                gap={12}
                radius={16}
                enableBorderGlow={false}
                enableSpotlight={false}
                spotlightRadius={300}
                clickEffect
                enableStars={false}
                particleCount={12}
                enableTilt={false}
                enableMagnetism={false}
                textAutoHide
                intro
              />
            </section>
          )}

          <AdminStats
            showOrderStats={tab === "orders"}
            totalOrders={orders.length}
            paidCount={paidOrders.length}
            completedCount={completedOrders.length}
            collectedCash={collectedCash}
            pendingCash={pendingCash}
          />

          <section className="space-y-6 pb-12">
            {tab === "orders" && (
              <>
                <PaymentSheets orders={orders as never[]} />
                <ProfitAndPackingSlip orders={orders as never[]} />
                <OrdersManager orders={orders} />
              </>
            )}
            {tab === "products" && (
              <>
                <MissedSalesRadar onOpenCoupons={() => setTab("coupons")} />
                <CatalogManager />
              </>
            )}
            {tab === "ads" && (
              <>
                <FestivalCampaignKit
                  onOpenAds={() => setTab("ads")}
                  onOpenCoupons={() => setTab("coupons")}
                />
                <AdsManager />
              </>
            )}
            {tab === "coupons" && <CouponsAndCharges />}
            {tab === "customers" && <CustomersManager />}
            {tab === "feedback" && <FeedbackManager />}
          </section>
        </main>
      </div>

      <GaniAssistant
        storeSnapshot={{
          totalRevenue: collectedCash,
          totalOrders: orders.length,
          pendingUtr: pendingOrders.length,
          confirmedOrdersCount: confirmedCount,
          lowStockCount: productsStats.outOfStock,
          currentTab: tab,
        }}
        onNavigateTab={(target) => {
          const validTabs = [
            "orders",
            "products",
            "ads",
            "coupons",
            "customers",
            "feedback",
          ];
          if (validTabs.includes(target)) {
            setTab(target as AdminTab);
          }
        }}
      />
    </div>
  );
}
