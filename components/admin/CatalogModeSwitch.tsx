"use client";

import React, { useEffect, useState } from "react";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  writeBatch,
} from "firebase/firestore";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  Layers,
  Loader2,
  Package,
} from "lucide-react";
import { adminDb } from "@/lib/firebase";

export type CatalogMode = "NORMAL" | "DROPSHIP" | "HYBRID";

interface SimpleProd {
  id: string;
  fulfillmentType?: string;
  active?: boolean;
}

const DEFAULT_NORMAL_CAT_SLUGS = [
  "diwali-ka-dhamaka",
  "fashion-wear",
  "electronics",
  "new-launch",
];

export function CatalogModeSwitch() {
  const [mode, setMode] = useState<CatalogMode>("NORMAL");
  const [products, setProducts] = useState<SimpleProd[]>([]);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [toast, setToast] = useState("");

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  useEffect(() => {
    const unsubCtrl = onSnapshot(
      doc(adminDb, "stats", "store_controls"),
      (snap) => {
        if (!snap.exists()) return;
        const m = String(snap.data()?.catalogMode || "NORMAL").toUpperCase();
        if (m === "NORMAL" || m === "DROPSHIP" || m === "HYBRID") {
          setMode(m);
        }
      }
    );

    const unsubProds = onSnapshot(collection(adminDb, "products"), (snap) => {
      setProducts(
        snap.docs.map((d) => ({
          id: d.id,
          fulfillmentType: d.data()?.fulfillmentType,
          active: d.data()?.active,
        }))
      );
    });

    return () => {
      unsubCtrl();
      unsubProds();
    };
  }, []);

  const normalProds = products.filter(
    (p) => String(p.fulfillmentType || "NORMAL").toUpperCase() !== "DROPSHIP"
  );
  const dropshipProds = products.filter(
    (p) => String(p.fulfillmentType || "").toUpperCase() === "DROPSHIP"
  );

  const normalLive = normalProds.filter((p) => p.active !== false).length;
  const dropshipLive = dropshipProds.filter((p) => p.active !== false).length;

  const setCatalogMode = async (next: CatalogMode) => {
    if (busyKey) return;
    setBusyKey(next);
    try {
      await setDoc(
        doc(adminDb, "stats", "store_controls"),
        { catalogMode: next, updatedAt: serverTimestamp() },
        { merge: true }
      );
      flash(
        next === "NORMAL"
          ? "Switched to NORMAL MODE (Own stock only)."
          : next === "DROPSHIP"
            ? "Switched to DROPSHIP MODE."
            : "Switched to HYBRID MODE (All catalogs live)."
      );
    } finally {
      setBusyKey(null);
    }
  };

  const syncAllCategoriesForGroup = async (
    target: "NORMAL" | "DROPSHIP",
    activeState: boolean
  ) => {
    const docId = target === "DROPSHIP" ? "dropship_categories" : "categories";
    const ref = doc(adminDb, "stats", docId);
    const snap = await getDoc(ref);
    const existing =
      (snap.exists()
        ? (snap.data()?.items as Record<string, Record<string, unknown>>)
        : {}) || {};

    const updated: Record<string, Record<string, unknown>> = {};
    if (target === "NORMAL") {
      DEFAULT_NORMAL_CAT_SLUGS.forEach((slug) => {
        updated[slug] = {
          ...(existing[slug] || {}),
          slug,
          active: activeState,
        };
      });
    }
    Object.entries(existing).forEach(([k, val]) => {
      updated[k] = {
        ...val,
        slug: (val?.slug as string) || k,
        active: activeState,
      };
    });

    await setDoc(
      ref,
      { items: updated, updatedAt: serverTimestamp() },
      { merge: true }
    );
  };

  const toggleGroup = async (target: "NORMAL" | "DROPSHIP") => {
    const list = target === "DROPSHIP" ? dropshipProds : normalProds;
    if (list.length === 0 || busyKey) return;
    const currentlyLive =
      target === "DROPSHIP" ? dropshipLive > 0 : normalLive > 0;
    const nextShow = !currentlyLive;
    setBusyKey(`bulk-${target}`);
    try {
      const batch = writeBatch(adminDb);
      list.forEach((p) => {
        batch.update(doc(adminDb, "products", p.id), {
          active: nextShow,
          hidden: !nextShow,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      await syncAllCategoriesForGroup(target, nextShow);
      try {
        sessionStorage.removeItem("lenka_categories_config");
        sessionStorage.removeItem("lenka_all_products_search");
      } catch {
        // Ignore storage error
      }
      flash(
        `${target === "NORMAL" ? "Normal" : "Dropship"} products & ALL categories are now ${
          nextShow ? "LIVE ON website" : "HIDDEN from website"
        }.`
      );
    } finally {
      setBusyKey(null);
    }
  };

  const options: {
    id: CatalogMode;
    label: string;
    desc: string;
    count: number;
    total: number;
    icon: React.ReactNode;
    activeClass: string;
    dotClass: string;
  }[] = [
    {
      id: "NORMAL",
      label: "Normal Mode",
      desc: "Only own-stock Products page items visible.",
      count: normalLive,
      total: normalProds.length,
      icon: <Package className="h-4 w-4" />,
      activeClass:
        "border-emerald-500 bg-emerald-500/15 text-emerald-500 shadow-sm ring-1 ring-emerald-500/40",
      dotClass: "bg-emerald-500",
    },
    {
      id: "DROPSHIP",
      label: "Dropship Mode",
      desc: "Only Dropshipping catalog items visible.",
      count: dropshipLive,
      total: dropshipProds.length,
      icon: <Globe className="h-4 w-4" />,
      activeClass:
        "border-sky-500 bg-sky-500/15 text-sky-500 shadow-sm ring-1 ring-sky-500/40",
      dotClass: "bg-sky-500",
    },
    {
      id: "HYBRID",
      label: "Hybrid Mode",
      desc: "Normal + Dropshipping both live together.",
      count: normalLive + dropshipLive,
      total: products.length,
      icon: <Layers className="h-4 w-4" />,
      activeClass:
        "border-purple-500 bg-purple-500/15 text-purple-500 shadow-sm ring-1 ring-purple-500/40",
      dotClass: "bg-purple-500",
    },
  ];

  const normalIsLive = normalLive > 0;
  const dropshipIsLive = dropshipLive > 0;

  return (
    <div className="space-y-4 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4 text-[var(--admin-text)] sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <Globe className="h-4 w-4 text-[var(--admin-accent)]" />
            Storefront Catalog Mode &amp; Visibility Controls
          </h3>
          <p className="text-[11px] text-[var(--admin-muted)]">
            Hides/shows ALL products AND categories together in 1 click.
          </p>
        </div>

        {toast && (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-500">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {toast}
          </div>
        )}
      </div>

      {/* 3-Mode Active Color Cards */}
      <div className="grid gap-3 md:grid-cols-3">
        {options.map((opt) => {
          const active = mode === opt.id;
          const loading = busyKey === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={busyKey !== null}
              onClick={() => setCatalogMode(opt.id)}
              className={`cursor-pointer rounded-xl border p-4 text-left transition-all ${
                active
                  ? opt.activeClass
                  : "border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-text)] hover:border-[var(--admin-border-strong)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-bold">
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    opt.icon
                  )}
                  {opt.label}
                </span>

                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    active
                      ? "bg-current/15"
                      : "border border-[var(--admin-border)] bg-[var(--admin-surface)] text-[var(--admin-muted)]"
                  }`}
                >
                  {active && (
                    <span
                      className={`h-1.5 w-1.5 animate-pulse rounded-full ${opt.dotClass}`}
                    />
                  )}
                  {active ? "ACTIVE" : "SWITCH"}
                </span>
              </div>

              <p className="mt-1.5 text-[11px] opacity-80">{opt.desc}</p>

              <div className="mt-2.5 flex items-center justify-between border-t border-current/10 pt-2 text-[10px] font-bold uppercase tracking-wider opacity-85">
                <span>
                  {opt.count} / {opt.total} Live
                </span>
                <span>{opt.count === 0 ? "All Hidden" : "Visible"}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Synced Product + Category Visibility Toggles */}
      <div className="grid gap-3 border-t border-[var(--admin-border)] pt-3 sm:grid-cols-2">
        <button
          type="button"
          disabled={busyKey !== null || normalProds.length === 0}
          onClick={() => toggleGroup("NORMAL")}
          className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-45 ${
            normalIsLive
              ? "border-emerald-500/50 bg-emerald-500/10 hover:bg-emerald-500/15"
              : "border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/15"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                normalIsLive
                  ? "bg-emerald-500 text-white"
                  : "bg-rose-500 text-white"
              }`}
            >
              {busyKey === "bulk-NORMAL" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : normalIsLive ? (
                <Eye className="h-4 w-4" />
              ) : (
                <EyeOff className="h-4 w-4" />
              )}
            </div>
            <div>
              <p className="text-xs font-bold">Normal Products &amp; Categories</p>
              <p
                className={`text-[11px] font-semibold ${
                  normalIsLive ? "text-emerald-500" : "text-rose-500"
                }`}
              >
                {normalProds.length === 0
                  ? "No products yet"
                  : normalIsLive
                    ? `${normalLive} / ${normalProds.length} LIVE — Click to Hide All`
                    : `0 / ${normalProds.length} HIDDEN — Click to Show All`}
              </p>
            </div>
          </div>

          <span
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
              normalIsLive ? "bg-emerald-500" : "bg-rose-500/70"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                normalIsLive ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </span>
        </button>

        <button
          type="button"
          disabled={busyKey !== null || dropshipProds.length === 0}
          onClick={() => toggleGroup("DROPSHIP")}
          className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-45 ${
            dropshipProds.length === 0
              ? "border-[var(--admin-border)] bg-[var(--admin-surface-2)]"
              : dropshipIsLive
                ? "border-emerald-500/50 bg-emerald-500/10 hover:bg-emerald-500/15"
                : "border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/15"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                dropshipProds.length === 0
                  ? "bg-[var(--admin-surface)] text-[var(--admin-muted)]"
                  : dropshipIsLive
                    ? "bg-emerald-500 text-white"
                    : "bg-rose-500 text-white"
              }`}
            >
              {busyKey === "bulk-DROPSHIP" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : dropshipIsLive ? (
                <Eye className="h-4 w-4" />
              ) : (
                <EyeOff className="h-4 w-4" />
              )}
            </div>
            <div>
              <p className="text-xs font-bold">Dropship Products &amp; Categories</p>
              <p
                className={`text-[11px] font-semibold ${
                  dropshipProds.length === 0
                    ? "text-[var(--admin-muted)]"
                    : dropshipIsLive
                      ? "text-emerald-500"
                      : "text-rose-500"
                }`}
              >
                {dropshipProds.length === 0
                  ? "0 items added yet"
                  : dropshipIsLive
                    ? `${dropshipLive} / ${dropshipProds.length} LIVE — Click to Hide All`
                    : `0 / ${dropshipProds.length} HIDDEN — Click to Show All`}
              </p>
            </div>
          </div>

          <span
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
              dropshipProds.length === 0
                ? "bg-[var(--admin-border-strong)]"
                : dropshipIsLive
                  ? "bg-emerald-500"
                  : "bg-rose-500/70"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                dropshipIsLive ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </span>
        </button>
      </div>
    </div>
  );
}
