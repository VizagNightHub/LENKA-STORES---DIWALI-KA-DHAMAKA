"use client";

import React, { useEffect, useState } from "react";
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  writeBatch,
} from "firebase/firestore";
import {
  Eye,
  EyeOff,
  Globe,
  Layers,
  Package,
  PauseCircle,
  PlayCircle,
} from "lucide-react";
import { adminDb } from "@/lib/firebase";

export type CatalogMode = "NORMAL" | "DROPSHIP" | "HYBRID";

interface SimpleProd {
  id: string;
  fulfillmentType?: string;
  active?: boolean;
}

export function CatalogModeSwitch() {
  const [mode, setMode] = useState<CatalogMode>("NORMAL");
  const [storePaused, setStorePaused] = useState(false);
  const [products, setProducts] = useState<SimpleProd[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const unsubCtrl = onSnapshot(
      doc(adminDb, "stats", "store_controls"),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        const m = String(d?.catalogMode || "NORMAL").toUpperCase();
        if (m === "NORMAL" || m === "DROPSHIP" || m === "HYBRID") {
          setMode(m);
        }
        setStorePaused(Boolean(d?.storePaused));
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
    setBusy(true);
    try {
      await setDoc(
        doc(adminDb, "stats", "store_controls"),
        { catalogMode: next, updatedAt: serverTimestamp() },
        { merge: true }
      );
    } finally {
      setBusy(false);
    }
  };

  const togglePause = async () => {
    setBusy(true);
    try {
      await setDoc(
        doc(adminDb, "stats", "store_controls"),
        { storePaused: !storePaused, updatedAt: serverTimestamp() },
        { merge: true }
      );
    } finally {
      setBusy(false);
    }
  };

  const bulkToggle = async (target: "NORMAL" | "DROPSHIP", show: boolean) => {
    const list = target === "DROPSHIP" ? dropshipProds : normalProds;
    if (list.length === 0) return;
    setBusy(true);
    try {
      const batch = writeBatch(adminDb);
      list.forEach((p) => {
        batch.update(doc(adminDb, "products", p.id), {
          active: show,
          hidden: !show,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } finally {
      setBusy(false);
    }
  };

  const options: {
    id: CatalogMode;
    label: string;
    desc: string;
    count: number;
    icon: React.ReactNode;
  }[] = [
    {
      id: "NORMAL",
      label: "Normal Mode",
      desc: "Only own-stock products live on website.",
      count: normalLive,
      icon: <Package className="h-4 w-4" />,
    },
    {
      id: "DROPSHIP",
      label: "Dropship Mode",
      desc: "Only Dropshipping catalog items live.",
      count: dropshipLive,
      icon: <Globe className="h-4 w-4" />,
    },
    {
      id: "HYBRID",
      label: "Hybrid Mode",
      desc: "Both catalogs live together seamlessly.",
      count: normalLive + dropshipLive,
      icon: <Layers className="h-4 w-4" />,
    },
  ];

  return (
    <div className="space-y-3 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4 text-[var(--admin-text)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <Globe className="h-4 w-4 text-[var(--admin-accent)]" />
            Storefront Catalog Mode &amp; Master Visibility
          </h3>
          <p className="text-[11px] text-[var(--admin-muted)]">
            Switch what shoppers see across the entire website in 1 click.
          </p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={togglePause}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
            storePaused
              ? "border-rose-500/40 bg-rose-500/15 text-rose-400"
              : "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
          }`}
        >
          {storePaused ? (
            <PauseCircle className="h-3.5 w-3.5" />
          ) : (
            <PlayCircle className="h-3.5 w-3.5" />
          )}
          {storePaused ? "Store Orders Paused" : "Store Accepting Orders"}
        </button>
      </div>

      <div className="grid gap-2.5 md:grid-cols-3">
        {options.map((opt) => {
          const active = mode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={busy}
              onClick={() => setCatalogMode(opt.id)}
              className={`cursor-pointer rounded-xl border p-3.5 text-left transition ${
                active
                  ? "border-[var(--admin-accent)] bg-[var(--admin-accent)] text-[var(--admin-accent-text)] shadow-sm"
                  : "border-[var(--admin-border)] bg-[var(--admin-surface-2)] hover:opacity-90"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                  {opt.icon}
                  {opt.label}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    active
                      ? "bg-white/20 text-current"
                      : "bg-[var(--admin-surface)] text-[var(--admin-muted)]"
                  }`}
                >
                  {opt.count} LIVE
                </span>
              </div>
              <p
                className={`mt-1 text-[11px] ${
                  active ? "opacity-85" : "text-[var(--admin-muted)]"
                }`}
              >
                {opt.desc}
              </p>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-[var(--admin-border)] pt-2.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
          1-Click Bulk:
        </span>
        <button
          type="button"
          disabled={busy || normalProds.length === 0}
          onClick={() => bulkToggle("NORMAL", true)}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-1 text-[11px] font-semibold hover:opacity-80 disabled:opacity-40"
        >
          <Eye className="h-3 w-3" />
          Show All Normal ({normalProds.length})
        </button>
        <button
          type="button"
          disabled={busy || normalProds.length === 0}
          onClick={() => bulkToggle("NORMAL", false)}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-1 text-[11px] font-semibold hover:opacity-80 disabled:opacity-40"
        >
          <EyeOff className="h-3 w-3" />
          Hide All Normal
        </button>
        <button
          type="button"
          disabled={busy || dropshipProds.length === 0}
          onClick={() => bulkToggle("DROPSHIP", true)}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-1 text-[11px] font-semibold hover:opacity-80 disabled:opacity-40"
        >
          <Eye className="h-3 w-3" />
          Show All Dropship ({dropshipProds.length})
        </button>
        <button
          type="button"
          disabled={busy || dropshipProds.length === 0}
          onClick={() => bulkToggle("DROPSHIP", false)}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-1 text-[11px] font-semibold hover:opacity-80 disabled:opacity-40"
        >
          <EyeOff className="h-3 w-3" />
          Hide All Dropship
        </button>
      </div>
    </div>
  );
}
