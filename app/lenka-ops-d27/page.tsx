"use client";

import { BankAutoVerifyCenter } from "@/components/admin/BankAutoVerifyCenter";
import {
  CatalogModeSwitch,
  type CatalogMode,
} from "@/components/admin/CatalogModeSwitch";
import { CustomerCareDesk } from "@/components/admin/CustomerCareDesk";
import { DataBackupCenter } from "@/components/admin/DataBackupCenter";
import { DropshippingHub } from "@/components/admin/DropshippingHub";
import { DropshippingOrders } from "@/components/admin/DropshippingOrders";
import {
  clearGaniSecurityLock,
  GaniSecurityGate,
} from "@/components/admin/GaniSecurityGate";
import { MailCenter } from "@/components/admin/MailCenter";
import { ShippingLabelsCenter } from "@/components/admin/ShippingLabelsCenter";
import { AdminCommandPalette } from "@/components/admin/AdminCommandPalette";
import {
  OverviewActionBar,
  type DateRangeKey,
} from "@/components/admin/OverviewActionBar";
import { AdminSubTabs } from "@/components/admin/AdminSubTabs";
import { MissedSalesRadar } from "@/components/admin/MissedSalesRadar";
import { GaniAssistant } from "@/components/gani/GaniAssistant";
import { PaymentSheets } from "@/components/admin/PaymentSheets";
import { FestivalCampaignKit } from "@/components/admin/FestivalCampaignKit";
import { ProfitAndPackingSlip } from "@/components/admin/ProfitAndPackingSlip";
import { LiveSiteMonitor } from "@/components/admin/LiveSiteMonitor";
import { OverviewOpsSuite } from "@/components/admin/OverviewOpsSuite";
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
import { adminAuth, adminDb } from "@/lib/firebase";
import { AdminWelcome } from "@/components/admin/AdminWelcome";

interface CategoryEntry {
  name?: string;
  slug?: string;
  active?: boolean;
}

interface ProductSummary {
  id: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  active: boolean;
}

interface CouponSummary {
  code: string;
  active: boolean;
  discount?: number | string;
}

interface AdSummary {
  title: string;
  active: boolean;
}

interface SiteErrorSummary {
  message: string;
  path: string;
  source: string;
}

interface MailThreadSummary {
  id: string;
  orderId?: string | null;
  customerEmail?: string;
  customerName?: string;
  subject?: string;
  lastEvent?: string;
  lastMessage?: string;
  lastSender?: string;
  unread?: boolean;
}

const VALID_TABS: AdminTab[] = [
  "overview",
  "live",
  "orders",
  "labels",
  "sheets",
  "bank",
  "products",
  "dropshipping",
  "support",
  "mail",
  "ads",
  "coupons",
  "customers",
  "feedback",
  "backup",
];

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
  overview: {
    title: "Store Overview",
    subtitle:
      "Switch Normal / Dropship / Hybrid mode, live revenue, and order pipeline.",
  },
  live: {
    title: "Live Site & Health",
    subtitle: "Real-time storefront preview, visitor traffic, and bug radar.",
  },
  orders: {
    title: "Orders & Fulfillment",
    subtitle: "Pack orders, manage dropship suppliers, and print packing slips.",
  },
  labels: {
    title: "Today Orders & Shipping Labels",
    subtitle:
      "Print Flipkart-style barcode labels for USB/Bluetooth thermal & A4 printers.",
  },
  sheets: {
    title: "Payment Verification Sheets",
    subtitle: "Verify UTR numbers, scan receipts with AI, and export CSV reports.",
  },
  bank: {
    title: "Bank Auto-Verify Setup",
    subtitle:
      "Connect read-only slice Bank credit email alerts via Google Apps Script.",
  },
  products: {
    title: "Products & 3D Catalog",
    subtitle: "Manage products, 3D (.glb) models, and restock low-stock items.",
  },
  dropshipping: {
    title: "Dropshipping Sourcing Sheet",
    subtitle:
      "Add products, manage custom categories & private Excel sourcing sheet.",
  },
  support: {
    title: "Customer Care Support Desk",
    subtitle: "WhatsApp-style live chat with GANI triage, CRM context & tickets.",
  },
  mail: {
    title: "Mail Center",
    subtitle:
      "Two-way sync with lenkaventures26@gmail.com — customer replies & RTO batch emails.",
  },
  ads: {
    title: "Ads & Festival Campaigns",
    subtitle: "Launch banners, sliders, popups & ready-to-post festival kits.",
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
  backup: {
    title: "Data & Backup Center",
    subtitle:
      "1-click JSON snapshots for full restore, Excel CSV exports & safe restore preview.",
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
  const [signingIn, setSigningIn] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [tab, setTab] = useState<AdminTab>("overview");
  const [ordersSubTab, setOrdersSubTab] = useState<
    "list" | "profit" | "dropship"
  >("list");
  const [productsSubTab, setProductsSubTab] = useState<"catalog" | "radar">(
    "catalog"
  );
  const [adsSubTab, setAdsSubTab] = useState<"manager" | "festival">("manager");
  const [dateRange, setDateRange] = useState<DateRangeKey>("7d");
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [enteredDashboard, setEnteredDashboard] = useState(false);
  const [ganiOpen, setGaniOpen] = useState(false);

  const [catalogMode, setCatalogMode] = useState<CatalogMode>("NORMAL");
  const [storePaused, setStorePaused] = useState(false);
  const [dropshipCount, setDropshipCount] = useState(0);

  const [productsStats, setProductsStats] = useState({
    total: 0,
    hidden: 0,
    outOfStock: 0,
  });
  const [productsList, setProductsList] = useState<ProductSummary[]>([]);
  const [couponsList, setCouponsList] = useState<CouponSummary[]>([]);
  const [adsList, setAdsList] = useState<AdSummary[]>([]);
  const [categoriesMap, setCategoriesMap] =
    useState<Record<string, CategoryEntry>>(DEFAULT_CATEGORIES);
  const [togglingCat, setTogglingCat] = useState<string | null>(null);
  const [adsCount, setAdsCount] = useState({ total: 0, active: 0 });
  const [couponsCount, setCouponsCount] = useState({ total: 0, active: 0 });
  const [customersCount, setCustomersCount] = useState(0);
  const [feedbackCount, setFeedbackCount] = useState(0);
  const [openSupportCount, setOpenSupportCount] = useState(0);
  const [mailThreads, setMailThreads] = useState<MailThreadSummary[]>([]);
  const [openSiteErrorsCount, setOpenSiteErrorsCount] = useState(0);
  const [siteErrorsList, setSiteErrorsList] = useState<SiteErrorSummary[]>([]);
  const [visits1h, setVisits1h] = useState(0);
  const [visits24h, setVisits24h] = useState(0);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("lenka_admin_theme");
      if (saved === "dark") setDarkMode(true);
      const savedEntered = window.sessionStorage.getItem("lenka_admin_entered");
      if (savedEntered === "1") setEnteredDashboard(true);
      const savedTab = window.sessionStorage.getItem("lenka_admin_tab");
      if (savedTab && VALID_TABS.includes(savedTab as AdminTab)) {
        setTab(savedTab as AdminTab);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const selectTab = (next: AdminTab) => {
    setTab(next);
    try {
      window.sessionStorage.setItem("lenka_admin_tab", next);
    } catch {
      // Ignore storage errors
    }
  };

  const toggleTheme = () => {
    setDarkMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(
          "lenka_admin_theme",
          next ? "dark" : "light"
        );
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(adminAuth, (u) => {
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

    const unsubControls = onSnapshot(
      doc(adminDb, "stats", "store_controls"),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as {
            catalogMode?: CatalogMode;
            storePaused?: boolean;
          };
          if (
            d.catalogMode === "NORMAL" ||
            d.catalogMode === "DROPSHIP" ||
            d.catalogMode === "HYBRID"
          ) {
            setCatalogMode(d.catalogMode);
          }
          setStorePaused(Boolean(d.storePaused));
        }
      }
    );

    const unsubOrders = onSnapshot(
      query(collection(adminDb, "orders"), orderBy("createdAt", "desc")),
      (snap) => {
        setOrders(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<OrderRecord, "id">),
          }))
        );
      }
    );

    const unsubProducts = onSnapshot(collection(adminDb, "products"), (snap) => {
      let hidden = 0;
      let outOfStock = 0;
      let dsCount = 0;
      const list: ProductSummary[] = [];

      snap.docs.forEach((d) => {
        const data = d.data() as {
          name?: string;
          title?: string;
          category?: string;
          price?: number;
          salePrice?: number;
          active?: boolean;
          stock?: number;
          fulfillmentType?: string;
          variants?: { stock?: number }[];
        };
        if ((data.fulfillmentType || "").toUpperCase() === "DROPSHIP") {
          dsCount++;
        }
        if (data.active === false) hidden++;

        let computedStock = 0;
        if (Array.isArray(data.variants) && data.variants.length > 0) {
          computedStock = data.variants.reduce(
            (s, v) => s + (Number(v.stock) || 0),
            0
          );
          if (computedStock <= 0) outOfStock++;
        } else if (typeof data.stock === "number") {
          computedStock = data.stock;
          if (data.stock <= 0) outOfStock++;
        } else {
          computedStock = -1;
        }

        list.push({
          id: d.id,
          name: String(data.name || data.title || d.id),
          category: String(data.category || "general"),
          price: Number(data.salePrice ?? data.price ?? 0),
          stock: computedStock,
          active: data.active !== false,
        });
      });

      setDropshipCount(dsCount);
      setProductsStats({ total: snap.size, hidden, outOfStock });
      setProductsList(list.slice(0, 40));
    });

    const unsubCategories = onSnapshot(
      doc(adminDb, "stats", "categories"),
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

    const unsubAds = onSnapshot(collection(adminDb, "ads"), (snap) => {
      const list: AdSummary[] = snap.docs.map((d) => {
        const data = d.data() as {
          title?: string;
          name?: string;
          active?: boolean;
        };
        return {
          title: String(data.title || data.name || d.id),
          active: data.active !== false,
        };
      });
      const active = list.filter((a) => a.active).length;
      setAdsCount({ total: snap.size, active });
      setAdsList(list.slice(0, 15));
    });

    const unsubCoupons = onSnapshot(collection(adminDb, "coupons"), (snap) => {
      const list: CouponSummary[] = snap.docs.map((d) => {
        const data = d.data() as {
          code?: string;
          active?: boolean;
          discount?: number | string;
          discountPercent?: number;
          discountValue?: number;
        };
        return {
          code: String(data.code || d.id),
          active: data.active !== false,
          discount: data.discount ?? data.discountPercent ?? data.discountValue,
        };
      });
      const active = list.filter((c) => c.active).length;
      setCouponsCount({ total: snap.size, active });
      setCouponsList(list.slice(0, 20));
    });

    const unsubCustomers = onSnapshot(collection(adminDb, "customers"), (snap) => {
      setCustomersCount(snap.size);
    });

    const unsubFeedback = onSnapshot(collection(adminDb, "feedback"), (snap) => {
      setFeedbackCount(snap.size);
    });

    const unsubSupport = onSnapshot(
      collection(adminDb, "support_chats"),
      (snap) => {
        const unread = snap.docs.filter((d) => {
          const data = d.data() as {
            status?: string;
            unreadForAdmin?: boolean;
            unreadAdmin?: boolean;
            alertPending?: boolean;
          };
          if ((data.status || "").toUpperCase() === "RESOLVED") return false;
          return Boolean(
            data.unreadForAdmin || data.unreadAdmin || data.alertPending
          );
        }).length;
        setOpenSupportCount(unread);
      },
      () => setOpenSupportCount(0)
    );

    const unsubMail = onSnapshot(
      collection(adminDb, "mail_threads"),
      (snap) => {
        setMailThreads(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MailThreadSummary, "id">),
          }))
        );
      },
      () => setMailThreads([])
    );

    const unsubSiteErrors = onSnapshot(
      collection(adminDb, "site_errors"),
      (snap) => {
        const openDocs = snap.docs.filter((d) => {
          const data = d.data() as { resolved?: boolean; status?: string };
          return data.resolved !== true && data.status !== "resolved";
        });
        setOpenSiteErrorsCount(openDocs.length);
        setSiteErrorsList(
          openDocs.slice(0, 15).map((d) => {
            const data = d.data() as {
              message?: string;
              path?: string;
              source?: string;
            };
            return {
              message: String(data.message || "Unknown error"),
              path: String(data.path || "/"),
              source: String(data.source || "runtime"),
            };
          })
        );
      },
      () => {
        setOpenSiteErrorsCount(0);
        setSiteErrorsList([]);
      }
    );

    const unsubSiteVisits = onSnapshot(
      collection(adminDb, "site_visits"),
      (snap) => {
        const now = Date.now();
        const oneHourAgo = now - 3600000;
        const dayAgo = now - 86400000;
        let c1h = 0;
        let c24h = 0;
        snap.docs.forEach((d) => {
          const data = d.data() as { createdAt?: unknown; timestamp?: unknown };
          const ms = toMs(data.createdAt ?? data.timestamp);
          if (ms >= oneHourAgo) c1h++;
          if (ms >= dayAgo) c24h++;
        });
        setVisits1h(c1h);
        setVisits24h(c24h);
      },
      () => {
        setVisits1h(0);
        setVisits24h(0);
      }
    );

    return () => {
      unsubControls();
      unsubOrders();
      unsubProducts();
      unsubCategories();
      unsubAds();
      unsubCoupons();
      unsubCustomers();
      unsubFeedback();
      unsubSupport();
      unsubMail();
      unsubSiteErrors();
      unsubSiteVisits();
    };
  }, [user]);

  const unreadMailCount = useMemo(
    () => mailThreads.filter((t) => t.unread === true).length,
    [mailThreads]
  );

  // Live Mail & Pending Email Stats for GANI (exact real numbers)
  const mailStats = useMemo(() => {
    const sentThreads = mailThreads.filter(
      (t) =>
        String(t.lastSender || "").toUpperCase() === "ADMIN" ||
        (t.lastEvent &&
          t.lastEvent.toUpperCase() !== "CUSTOMER_REPLY" &&
          t.lastEvent.toUpperCase() !== "INBOUND")
    );
    const unreadReplies = mailThreads.filter(
      (t) =>
        t.unread === true &&
        (String(t.lastSender || "").toUpperCase() === "CUSTOMER" ||
          String(t.lastEvent || "").toUpperCase() === "CUSTOMER_REPLY")
    );

    const lastEventByOrder = new Map<string, string>();
    mailThreads.forEach((t) => {
      const oid = String(t.orderId || "").trim().toLowerCase();
      if (oid && t.lastEvent) {
        lastEventByOrder.set(oid, String(t.lastEvent).toUpperCase());
      }
    });

    const ordersNeedingMail: Array<{
      orderId: string;
      customerName: string;
      email: string;
      status: string;
      suggestedEvent: string;
    }> = [];
    const rtoNeedingMail: Array<{
      orderId: string;
      customerName: string;
      email: string;
      refundStatus: string;
      suggestedEvent: string;
    }> = [];
    let ordersMissingEmailCount = 0;
    let rtoMissingEmailCount = 0;

    for (const o of orders) {
      const ext = o as OrderRecord & {
        customerEmail?: string;
        email?: string;
      };
      const mail = String(ext.customerEmail || ext.email || "").trim();
      const oid = String(ext.orderId || ext.id || "").trim();
      const oidKey = oid.toLowerCase();
      const st = String(ext.status || "").toUpperCase();
      const rs = String(ext.refundStatus || "").toUpperCase();
      const lastEv = lastEventByOrder.get(oidKey) || "";

      const isRtoOrRefund =
        st.includes("RTO") ||
        st.includes("CANCEL") ||
        rs.includes("APPEAL") ||
        rs.includes("REFUND");

      if (isRtoOrRefund) {
        const targetEv =
          rs === "REFUNDED"
            ? "REFUNDED"
            : rs === "REFUND_PENDING"
              ? "REFUND_PENDING"
              : "APPEAL_UNDER_PROCESS";
        if (lastEv !== targetEv) {
          if (!mail) {
            rtoMissingEmailCount++;
          } else {
            rtoNeedingMail.push({
              orderId: oid,
              customerName: String(ext.customerName || "Customer"),
              email: mail,
              refundStatus: rs || st,
              suggestedEvent: targetEv,
            });
          }
        }
        continue;
      }

      let targetEv = "";
      if (st === "CONFIRMED") targetEv = "CONFIRMED";
      else if (st === "READY_TO_DISPATCH") targetEv = "READY_TO_DISPATCH";
      else if (st === "DISPATCHED" || st === "IN_TRANSIT") targetEv = "IN_TRANSIT";
      else if (st === "DELIVERED" || st === "COMPLETED") targetEv = "DELIVERED";

      if (targetEv && lastEv !== targetEv) {
        if (!mail) {
          ordersMissingEmailCount++;
        } else {
          ordersNeedingMail.push({
            orderId: oid,
            customerName: String(ext.customerName || "Customer"),
            email: mail,
            status: st,
            suggestedEvent: targetEv,
          });
        }
      }
    }

    return {
      totalThreads: mailThreads.length,
      totalSent: sentThreads.length,
      unreadMailsCount: unreadMailCount,
      unreadRepliesCount: unreadReplies.length,
      unreadReplies: unreadReplies.slice(0, 10).map((t) => ({
        orderId: t.orderId || null,
        customerName: t.customerName || "Customer",
        email: t.customerEmail || "",
        subject: t.subject || "",
        message: (t.lastMessage || "").slice(0, 180),
      })),
      ordersNeedingMailCount: ordersNeedingMail.length,
      ordersMissingEmailCount,
      ordersNeedingMail: ordersNeedingMail.slice(0, 15),
      rtoNeedingMailCount: rtoNeedingMail.length,
      rtoMissingEmailCount,
      rtoNeedingMail: rtoNeedingMail.slice(0, 15),
    };
  }, [mailThreads, orders, unreadMailCount]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (signingIn) return;
    setAuthError("");
    if (email.trim().toLowerCase().endsWith("@users.lenkastore.in")) {
      setAuthError("Customer accounts cannot access Admin.");
      return;
    }
    setSigningIn(true);
    try {
      await signInWithEmailAndPassword(adminAuth, email.trim(), password);
    } catch {
      setAuthError("Invalid admin credentials.");
    } finally {
      setSigningIn(false);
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
        doc(adminDb, "stats", "categories"),
        {
          items: {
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
      try {
        window.sessionStorage.removeItem("lenka_categories_config");
      } catch {
        // Ignore storage error
      }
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

  const filteredPeriodStats = useMemo(() => {
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const cutoff =
      dateRange === "today"
        ? startOfToday.getTime()
        : dateRange === "7d"
          ? now - 7 * 86400000
          : dateRange === "30d"
            ? now - 30 * 86400000
            : 0;

    const scoped = orders.filter((o) => {
      if (cutoff === 0) return true;
      const ms = toMs((o as unknown as { createdAt?: unknown }).createdAt);
      return ms >= cutoff;
    });

    const revenue = scoped.reduce(
      (sum, o) => sum + (Number(o.totalAmount) || 0),
      0
    );
    return { count: scoped.length, revenue };
  }, [orders, dateRange]);

  const bentoItems: MagicBentoItem[] = useMemo(
    () => [
      {
        id: "revenue-live",
        title: "Collected Revenue",
        description: `${paidOrders.length} verified paid orders`,
        visual: (
          <div className="flex h-full flex-col justify-between">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xl font-bold text-[var(--admin-text)]">
                ₹{collectedCash.toLocaleString("en-IN")}
              </span>
              <span className="rounded-full border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2 py-0.5 text-[10px] font-semibold text-[var(--admin-muted)]">
                LIVE
              </span>
            </div>
            <div className="mt-2 space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-[var(--admin-muted)]">
                <span>Pending UTR</span>
                <span className="font-semibold text-[var(--admin-warning-text)]">
                  ₹{pendingCash.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="flex items-center justify-between text-[var(--admin-muted)]">
                <span>Completed</span>
                <span className="font-semibold text-[var(--admin-success-text)]">
                  {completedOrders.length} orders
                </span>
              </div>
            </div>
          </div>
        ),
        onClick: () => selectTab("sheets"),
      },
      {
        id: "orders-7d",
        title: "Last 7 Days Orders",
        description: `${orders.length} total · ${pendingOrders.length} pending`,
        visual: (
          <div className="flex h-full flex-col justify-between">
            <div className="flex items-baseline justify-between">
              <span className="text-lg font-bold text-[var(--admin-text)]">
                {orders.length} Orders
              </span>
              <span className="text-[11px] text-[var(--admin-muted)]">
                7D Flow
              </span>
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
                        day.amount > 0
                          ? "bg-[var(--admin-accent)]"
                          : "bg-[var(--admin-border-strong)]"
                      }`}
                      style={{ height: `${pct}%` }}
                    />
                    <span className="text-[9px] text-[var(--admin-muted)]">
                      {day.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ),
        onClick: () => selectTab("orders"),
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
                  className="flex items-center justify-between rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {isOn ? (
                      <Eye className="h-3.5 w-3.5 shrink-0 text-[var(--admin-success-text)]" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 shrink-0 text-[var(--admin-muted)]" />
                    )}
                    <span className="truncate text-xs font-semibold text-[var(--admin-text)]">
                      {entry.name || key}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={togglingCat === key}
                    onClick={(e) => toggleCategory(e, key, entry)}
                    className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[10px] font-bold transition ${
                      isOn
                        ? "border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] text-[var(--admin-success-text)]"
                        : "border-[var(--admin-border-strong)] bg-[var(--admin-surface)] text-[var(--admin-muted)]"
                    }`}
                  >
                    {togglingCat === key ? "..." : isOn ? "LIVE ON" : "HIDDEN"}
                  </button>
                </div>
              );
            })}
          </div>
        ),
        onClick: () => selectTab("products"),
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
                tone: "border-[var(--admin-warning-border)] bg-[var(--admin-warning-bg)] text-[var(--admin-warning-text)]",
              },
              {
                label: "Confirmed & Packing",
                count: confirmedCount,
                tone: "border-[var(--admin-border-strong)] bg-[var(--admin-surface)] text-[var(--admin-text)]",
              },
              {
                label: "Dispatched / In Transit",
                count: transitCount,
                tone: "border-[var(--admin-border-strong)] bg-[var(--admin-surface)] text-[var(--admin-text)]",
              },
              {
                label: "Completed Delivered",
                count: completedOrders.length,
                tone: "border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] text-[var(--admin-success-text)]",
              },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2"
              >
                <span className="text-xs font-medium text-[var(--admin-text)]">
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
        onClick: () => selectTab("orders"),
      },
      {
        id: "catalog-promos",
        title: "Products, Ads & Coupons",
        description: `${productsStats.hidden} hidden · ${dropshipCount} dropship`,
        visual: (
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-2">
              <p className="text-[10px] text-[var(--admin-muted)]">Products</p>
              <p className="text-base font-bold text-[var(--admin-text)]">
                {productsStats.total}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-2">
              <p className="text-[10px] text-[var(--admin-muted)]">Dropship</p>
              <p className="text-base font-bold text-[var(--admin-warning-text)]">
                {dropshipCount}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-2">
              <p className="text-[10px] text-[var(--admin-muted)]">
                Active Ads
              </p>
              <p className="text-base font-bold text-[var(--admin-text)]">
                {adsCount.active}/{adsCount.total}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-2">
              <p className="text-[10px] text-[var(--admin-muted)]">Coupons</p>
              <p className="text-base font-bold text-[var(--admin-text)]">
                {couponsCount.active}/{couponsCount.total}
              </p>
            </div>
          </div>
        ),
        onClick: () => selectTab("dropshipping"),
      },
      {
        id: "customers-feedback",
        title: "Customers & Feedback",
        description: "Live registered users & store reviews",
        visual: (
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-2.5">
              <p className="text-[10px] text-[var(--admin-muted)]">Customers</p>
              <p className="mt-0.5 text-lg font-bold text-[var(--admin-text)]">
                {customersCount}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-2.5">
              <p className="text-[10px] text-[var(--admin-muted)]">Feedback</p>
              <p className="mt-0.5 text-lg font-bold text-[var(--admin-text)]">
                {feedbackCount}
              </p>
            </div>
          </div>
        ),
        onClick: () => selectTab("customers"),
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
      dropshipCount,
      adsCount,
      couponsCount,
      customersCount,
      feedbackCount,
    ]
  );

  if (authLoading) {
    return (
      <div className="lenka-admin lenka-admin-light flex min-h-screen items-center justify-center text-sm font-medium text-[var(--admin-muted)]">
        Loading workspace...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="lenka-admin lenka-admin-light flex min-h-screen items-center justify-center px-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm space-y-4 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-7 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)]">
              <img
                src="/images/lenka-stores.png"
                alt="Lenka Stores"
                className="h-full w-full object-contain p-1"
              />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--admin-muted)]">
                Private Operations
              </p>
              <h1 className="text-lg font-bold text-[var(--admin-text)]">
                LENKA STORES Admin
              </h1>
            </div>
          </div>
          {authError && (
            <p className="rounded-lg border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] px-3 py-2 text-xs font-medium text-[var(--admin-danger-text)]">
              {authError}
            </p>
          )}
          <input
            type="email"
            placeholder="Admin Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-4 py-3 text-sm text-[var(--admin-text)] outline-none transition focus:border-[var(--admin-accent)]"
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-4 py-3 text-sm text-[var(--admin-text)] outline-none transition focus:border-[var(--admin-accent)]"
          />
          <button
            type="submit"
            disabled={signingIn}
            className="w-full cursor-pointer rounded-xl bg-[var(--admin-accent)] py-3 text-sm font-semibold text-[var(--admin-accent-text)] transition hover:opacity-90 disabled:opacity-60"
          >
            {signingIn ? "Signing In..." : "Sign In"}
          </button>
        </form>
      </div>
    );
  }

  const currentHeader = TAB_TITLES[tab];
  if (!enteredDashboard) {
    return (
      <AdminWelcome
        onEnter={() => {
          setEnteredDashboard(true);
          try {
            window.sessionStorage.setItem("lenka_admin_entered", "1");
          } catch {
            // Ignore storage errors
          }
        }}
      />
    );
  }

  return (
    <GaniSecurityGate adminEmail={user.email || undefined}>
      <div
        className={`lenka-admin min-h-screen transition-colors duration-200 ${
          darkMode ? "lenka-admin-dark" : "lenka-admin-light"
        }`}
      >
        <AdminSidebar
          activeTab={tab}
          onSelectTab={selectTab}
          userEmail={user.email}
          onSignOut={() => {
            clearGaniSecurityLock();
            setEnteredDashboard(false);
            try {
              window.sessionStorage.removeItem("lenka_admin_entered");
              window.sessionStorage.removeItem("lenka_admin_tab");
            } catch {
              // Ignore storage errors
            }
            signOut(adminAuth);
          }}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          counts={{
            orders: orders.length,
            readyLabels: confirmedCount + transitCount,
            pendingUtr: pendingOrders.length,
            products: productsStats.total,
            dropshipping: dropshipCount,
            unreadMail: unreadMailCount > 0 ? unreadMailCount : undefined,
            ads: adsCount.active,
            coupons: couponsCount.active,
            customers: customersCount,
            openSupport: openSupportCount > 0 ? openSupportCount : undefined,
            feedback: feedbackCount,
            siteErrors: openSiteErrorsCount,
          }}
        />

        <div
          className={`min-w-0 overflow-x-hidden lg:pl-[264px] transition-[padding] duration-300 ease-out ${
            ganiOpen ? "lg:pr-[480px]" : ""
          }`}
        >
          <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-[var(--admin-border)] bg-[var(--admin-surface)]/95 px-4 py-3.5 backdrop-blur-md sm:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open menu"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-text)] lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold tracking-tight text-[var(--admin-text)] sm:text-lg">
                  {currentHeader.title}
                </h2>
                <p className="hidden truncate text-xs text-[var(--admin-muted)] sm:block">
                  {currentHeader.subtitle}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => selectTab("overview")}
                title="Click to switch Normal / Dropship / Hybrid Mode on Overview"
                className={`hidden cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider transition hover:opacity-85 sm:inline-flex ${
                  storePaused
                    ? "border-rose-500/50 bg-rose-500/15 text-rose-400"
                    : catalogMode === "DROPSHIP"
                      ? "border-sky-500/50 bg-sky-500/15 text-sky-400"
                      : catalogMode === "HYBRID"
                        ? "border-purple-500/50 bg-purple-500/15 text-purple-400"
                        : "border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-text)]"
                }`}
              >
                ● {storePaused ? "PAUSED" : `${catalogMode} MODE`}
              </button>
              <AdminCommandPalette
                orders={orders as never[]}
                onNavigateTab={(target) => selectTab(target)}
              />
              <button
                type="button"
                onClick={toggleTheme}
                className="flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-1.5 text-[11px] font-semibold text-[var(--admin-text)] transition hover:opacity-85"
              >
                {darkMode ? <Sun size={13} /> : <Moon size={13} />}
                {darkMode ? "Light" : "Dark"}
              </button>
              <span className="shrink-0 rounded-full border border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--admin-success-text)]">
                ● Live Sync
              </span>
            </div>
          </header>

          <main className="w-full space-y-6 px-4 py-6 sm:px-6 lg:px-8">
            <section className="space-y-6 pb-12">
              {tab === "overview" && (
                <div className="space-y-6">
                  <CatalogModeSwitch />
                  <OverviewActionBar
                    pendingUtrCount={pendingOrders.length}
                    outOfStockCount={productsStats.outOfStock}
                    activeAdsCount={adsCount.active}
                    dateRange={dateRange}
                    onDateRangeChange={setDateRange}
                    filteredRevenue={filteredPeriodStats.revenue}
                    filteredOrdersCount={filteredPeriodStats.count}
                    onOpenSheets={() => selectTab("sheets")}
                    onOpenRadar={() => {
                      setProductsSubTab("radar");
                      selectTab("products");
                    }}
                    onOpenAds={() => {
                      setAdsSubTab("manager");
                      selectTab("ads");
                    }}
                  />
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
                  <AdminStats
                    showOrderStats={true}
                    totalOrders={orders.length}
                    paidCount={paidOrders.length}
                    completedCount={completedOrders.length}
                    collectedCash={collectedCash}
                    pendingCash={pendingCash}
                  />
                </div>
              )}

              {tab === "live" && (
                <div className="space-y-6">
                  <LiveSiteMonitor />
                  <OverviewOpsSuite
                    orders={orders as unknown as Array<Record<string, unknown>>}
                    products={
                      productsList as unknown as Array<Record<string, unknown>>
                    }
                    onOpenOrders={() => selectTab("orders")}
                    onOpenProducts={() => selectTab("products")}
                  />
                </div>
              )}

              {tab === "orders" && (
                <div className="space-y-5">
                  <AdminSubTabs
                    items={[
                      { id: "list", label: "All Orders", badge: orders.length },
                      { id: "profit", label: "Profit & Packing Slip" },
                      { id: "dropship", label: "Dropshipping Orders" },
                    ]}
                    active={ordersSubTab}
                    onChange={setOrdersSubTab}
                  />
                  {ordersSubTab === "list" && <OrdersManager orders={orders} />}
                  {ordersSubTab === "profit" && (
                    <ProfitAndPackingSlip orders={orders as never[]} />
                  )}
                  {ordersSubTab === "dropship" && (
                    <DropshippingOrders orders={orders} />
                  )}
                </div>
              )}

              {tab === "labels" && <ShippingLabelsCenter orders={orders} />}

              {tab === "sheets" && (
                <div className="space-y-5">
                  <PaymentSheets orders={orders as never[]} />
                </div>
              )}

              {tab === "bank" && <BankAutoVerifyCenter orders={orders} />}

              {tab === "products" && (
                <div className="space-y-5">
                  <AdminSubTabs
                    items={[
                      {
                        id: "catalog",
                        label: "Catalog & 3D",
                        badge: productsStats.total,
                      },
                      {
                        id: "radar",
                        label: "Stock Radar",
                        badge: productsStats.outOfStock,
                      },
                    ]}
                    active={productsSubTab}
                    onChange={setProductsSubTab}
                  />
                  {productsSubTab === "catalog" && <CatalogManager />}
                  {productsSubTab === "radar" && (
                    <MissedSalesRadar
                      onOpenCoupons={() => selectTab("coupons")}
                    />
                  )}
                </div>
              )}

              {tab === "dropshipping" && <DropshippingHub />}

              {tab === "support" && (
                <CustomerCareDesk orders={orders} adminEmail={user.email} />
              )}

              {tab === "mail" && <MailCenter orders={orders as never[]} />}

              {tab === "ads" && (
                <div className="space-y-5">
                  <AdminSubTabs
                    items={[
                      {
                        id: "manager",
                        label: "Banners & Popups",
                        badge: adsCount.active,
                      },
                      { id: "festival", label: "Festival Campaign Kit" },
                    ]}
                    active={adsSubTab}
                    onChange={setAdsSubTab}
                  />
                  {adsSubTab === "manager" && <AdsManager />}
                  {adsSubTab === "festival" && (
                    <FestivalCampaignKit
                      onOpenAds={() => setAdsSubTab("manager")}
                      onOpenCoupons={() => selectTab("coupons")}
                    />
                  )}
                </div>
              )}

              {tab === "coupons" && <CouponsAndCharges />}
              {tab === "customers" && <CustomersManager />}
              {tab === "feedback" && <FeedbackManager />}
              {tab === "backup" && <DataBackupCenter />}
            </section>
          </main>
        </div>

        <GaniAssistant
          isOpen={ganiOpen}
          onOpenChange={setGaniOpen}
          storeSnapshot={{
            totalRevenue: collectedCash,
            totalOrders: orders.length,
            pendingUtr: pendingOrders.length,
            confirmedOrdersCount: confirmedCount,
            lowStockCount: productsStats.outOfStock,
            hiddenProductsCount: productsStats.hidden,
            customersCount,
            feedbackCount,
            currentTab: tab,
            productsList,
            couponsList,
            adsList,
            categoriesList: Object.entries(categoriesMap).map(([key, c]) => ({
              name: c.name || key,
              active: c.active !== false,
            })),
            siteErrorsList,
            openSiteErrorsCount,
            visits1h,
            visits24h,
            mailStats,
          }}
          onNavigateTab={(target) => {
            if (VALID_TABS.includes(target as AdminTab)) {
              selectTab(target as AdminTab);
            }
          }}
        />
      </div>
    </GaniSecurityGate>
  );
}
