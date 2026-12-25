"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Layers,
  Package,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { adminDb } from "@/lib/firebase";

interface DropshipCategory {
  name: string;
  slug: string;
  active: boolean;
}

interface StoreProduct {
  id: string;
  name?: string;
  title?: string;
  productType?: string;
  category?: string;
  price?: number;
  salePrice?: number;
  comparePrice?: number;
  description?: string;
  image?: string;
  images?: string[];
  active?: boolean;
  fulfillmentType?: "NORMAL" | "DROPSHIP" | string;
  supplierPlatform?: string;
  supplierUrl?: string;
  supplierCost?: number;
  estimatedShipDays?: string;
  lastCheckedAt?: string;
  serialCode?: string;
  createdAt?: unknown;
}

const DEFAULT_DS_CATEGORIES: Record<string, DropshipCategory> = {
  "trending-gadgets": {
    name: "Trending Gadgets",
    slug: "trending-gadgets",
    active: true,
  },
  "home-kitchen": {
    name: "Home & Kitchen",
    slug: "home-kitchen",
    active: true,
  },
  "mobile-accessories": {
    name: "Mobile Accessories",
    slug: "mobile-accessories",
    active: true,
  },
};

const PLATFORM_SUGGESTIONS = [
  "Meesho",
  "GlowRoad",
  "IndiaMART",
  "Amazon",
  "Flipkart",
  "CJ Dropshipping",
  "Local Wholesale",
];

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function daysAgo(iso?: string): number | null {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms)) return null;
  return Math.max(0, Math.floor(ms / 86400000));
}

function csvCell(val: unknown): string {
  if (val === null || val === undefined) return "";
  return `"${String(val).replace(/"/g, '""')}"`;
}

export function DropshippingHub() {
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [categories, setCategories] =
    useState<Record<string, DropshipCategory>>(DEFAULT_DS_CATEGORIES);

  const [newCatName, setNewCatName] = useState("");
  const [saving, setSaving] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");

  // Sheet Filters & Selection
  const [search, setSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Simple Product Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [productType, setProductType] = useState("Physical");
  const [category, setCategory] = useState("trending-gadgets");
  const [supplierPlatform, setSupplierPlatform] = useState("");
  const [supplierUrl, setSupplierUrl] = useState("");
  const [supplierCost, setSupplierCost] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [comparePrice, setComparePrice] = useState("");
  const [shipDays, setShipDays] = useState("5–8 Days");
  const [imageUrl, setImageUrl] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  useEffect(() => {
    const unsubCats = onSnapshot(
      doc(adminDb, "stats", "dropship_categories"),
      (snap) => {
        if (snap.exists()) {
          const items = snap.data()?.items as
            | Record<string, DropshipCategory>
            | undefined;
          if (items && Object.keys(items).length > 0) {
            setCategories(items);
          }
        }
      }
    );

    const unsubProducts = onSnapshot(
      collection(adminDb, "products"),
      (snap) => {
        const list: StoreProduct[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StoreProduct, "id">),
        }));
        setProducts(list);
      }
    );

    return () => {
      unsubCats();
      unsubProducts();
    };
  }, []);

  const dropshipProducts = useMemo(
    () =>
      products.filter(
        (p) => (p.fulfillmentType || "").toUpperCase() === "DROPSHIP"
      ),
    [products]
  );

  const filteredDropship = useMemo(() => {
    return dropshipProducts.filter((p) => {
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        (p.name || p.title || "").toLowerCase().includes(q) ||
        (p.supplierPlatform || "").toLowerCase().includes(q) ||
        (p.category || "").toLowerCase().includes(q) ||
        (p.productType || "").toLowerCase().includes(q) ||
        (p.serialCode || "").toLowerCase().includes(q);
      const matchPlatform =
        platformFilter === "ALL" ||
        (p.supplierPlatform || "Manual") === platformFilter;
      const matchCat =
        categoryFilter === "ALL" || (p.category || "") === categoryFilter;
      return matchSearch && matchPlatform && matchCat;
    });
  }, [dropshipProducts, search, platformFilter, categoryFilter]);

  const platformOptions = useMemo(() => {
    const set = new Set<string>(PLATFORM_SUGGESTIONS);
    dropshipProducts.forEach((p) => {
      if (p.supplierPlatform) set.add(p.supplierPlatform);
    });
    return Array.from(set);
  }, [dropshipProducts]);

  const summary = useMemo(() => {
    const live = dropshipProducts.filter((p) => p.active !== false).length;
    const lowMargin = dropshipProducts.filter((p) => {
      const sell = Number(p.salePrice ?? p.price ?? 0);
      const cost = Number(p.supplierCost ?? 0);
      if (sell <= 0 || cost <= 0) return false;
      const profit = sell - cost;
      const margin = (profit / sell) * 100;
      return profit < 100 || margin < 15;
    }).length;
    const avgProfit =
      dropshipProducts.length > 0
        ? Math.round(
            dropshipProducts.reduce((s, p) => {
              const sell = Number(p.salePrice ?? p.price ?? 0);
              const cost = Number(p.supplierCost ?? 0);
              return s + (sell - cost);
            }, 0) / dropshipProducts.length
          )
        : 0;
    return { total: dropshipProducts.length, live, lowMargin, avgProfit };
  }, [dropshipProducts]);

  // Live profit preview inside form
  const formCost = Number(supplierCost) || 0;
  const formSell = Number(sellingPrice) || 0;
  const formProfit = formSell - formCost;
  const formMargin = formSell > 0 ? Math.round((formProfit / formSell) * 100) : 0;

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCatName.trim();
    if (!clean) return;
    const slug = slugify(clean);
    if (!slug) return;
    try {
      const next = {
        ...categories,
        [slug]: { name: clean, slug, active: true },
      };
      await setDoc(
        doc(adminDb, "stats", "dropship_categories"),
        { items: next, updatedAt: serverTimestamp() },
        { merge: true }
      );
      setNewCatName("");
      setCategory(slug);
      showToast(`Category "${clean}" added.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add category.");
    }
  };

  const handleToggleCategory = async (slug: string) => {
    const cur = categories[slug];
    if (!cur) return;
    try {
      const next = {
        ...categories,
        [slug]: { ...cur, active: !cur.active },
      };
      await setDoc(
        doc(adminDb, "stats", "dropship_categories"),
        { items: next, updatedAt: serverTimestamp() },
        { merge: true }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Category update failed.");
    }
  };

  const handleDeleteCategory = async (slug: string) => {
    const copy = { ...categories };
    delete copy[slug];
    try {
      await setDoc(
        doc(adminDb, "stats", "dropship_categories"),
        { items: copy, updatedAt: serverTimestamp() },
        { merge: true }
      );
      showToast("Category removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setProductType("Physical");
    setSupplierPlatform("");
    setSupplierUrl("");
    setSupplierCost("");
    setSellingPrice("");
    setComparePrice("");
    setShipDays("5–8 Days");
    setImageUrl("");
    setDescription("");
    setIsActive(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !sellingPrice) {
      setError("Product name & selling price are required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const sell = Number(sellingPrice) || 0;
      const cost = Number(supplierCost) || 0;
      const payload = {
        name: name.trim(),
        title: name.trim(),
        productType: productType.trim() || "Physical",
        category,
        price: sell,
        salePrice: sell,
        comparePrice: Number(comparePrice) || 0,
        description: description.trim(),
        image: imageUrl.trim(),
        images: imageUrl.trim() ? [imageUrl.trim()] : [],
        active: isActive,
        hidden: !isActive,
        fulfillmentType: "DROPSHIP",
        supplierPlatform: supplierPlatform.trim() || "Manual",
        supplierUrl: supplierUrl.trim(),
        supplierCost: cost,
        estimatedShipDays: shipDays.trim() || "5–8 Days",
        lastCheckedAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      };

      if (editingId) {
        await updateDoc(doc(adminDb, "products", editingId), payload);
        showToast("Product updated!");
      } else {
        const serialCode = `DS${String(dropshipProducts.length + 1).padStart(
          2,
          "0"
        )}`;
        await addDoc(collection(adminDb, "products"), {
          ...payload,
          serialCode,
          createdAt: serverTimestamp(),
        });
        showToast("Product added to Sourcing Sheet!");
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save product.");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (p: StoreProduct) => {
    setEditingId(p.id);
    setName(p.name || p.title || "");
    setProductType(p.productType || "Physical");
    setCategory(p.category || "trending-gadgets");
    setSupplierPlatform(p.supplierPlatform || "");
    setSupplierUrl(p.supplierUrl || "");
    setSupplierCost(p.supplierCost ? String(p.supplierCost) : "");
    setSellingPrice(String(p.salePrice ?? p.price ?? ""));
    setComparePrice(p.comparePrice ? String(p.comparePrice) : "");
    setShipDays(p.estimatedShipDays || "5–8 Days");
    setImageUrl(p.image || p.images?.[0] || "");
    setDescription(p.description || "");
    setIsActive(p.active !== false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const cloneProduct = async (p: StoreProduct) => {
    try {
      const serialCode = `DS${String(dropshipProducts.length + 1).padStart(
        2,
        "0"
      )}`;
      await addDoc(collection(adminDb, "products"), {
        name: `${p.name || p.title || "Item"} (Copy)`,
        title: `${p.name || p.title || "Item"} (Copy)`,
        productType: p.productType || "Physical",
        category: p.category || "trending-gadgets",
        price: Number(p.salePrice ?? p.price ?? 0),
        salePrice: Number(p.salePrice ?? p.price ?? 0),
        comparePrice: Number(p.comparePrice ?? 0),
        description: p.description || "",
        image: p.image || p.images?.[0] || "",
        images: p.image ? [p.image] : [],
        active: false,
        hidden: true,
        fulfillmentType: "DROPSHIP",
        supplierPlatform: p.supplierPlatform || "Manual",
        supplierUrl: p.supplierUrl || "",
        supplierCost: Number(p.supplierCost ?? 0),
        estimatedShipDays: p.estimatedShipDays || "5–8 Days",
        serialCode,
        lastCheckedAt: new Date().toISOString(),
        createdAt: serverTimestamp(),
      });
      showToast("Cloned as hidden draft!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Clone failed.");
    }
  };

  const toggleProductActive = async (p: StoreProduct) => {
    try {
      const next = p.active === false;
      await updateDoc(doc(adminDb, "products", p.id), {
        active: next,
        hidden: !next,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Toggle failed.");
    }
  };

  const markCheckedToday = async (p: StoreProduct) => {
    try {
      await updateDoc(doc(adminDb, "products", p.id), {
        lastCheckedAt: new Date().toISOString(),
      });
      showToast(`Verified price & stock for ${p.name || p.title}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    }
  };

  const deleteProduct = async (id: string) => {
    try {
      await deleteDoc(doc(adminDb, "products", id));
      showToast("Product deleted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  const handleBulkSelected = async (action: "HIDE" | "SHOW" | "DELETE") => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const batch = writeBatch(adminDb);
      selectedIds.forEach((id) => {
        const ref = doc(adminDb, "products", id);
        if (action === "DELETE") batch.delete(ref);
        else
          batch.update(ref, {
            active: action === "SHOW",
            hidden: action !== "SHOW",
          });
      });
      await batch.commit();
      setSelectedIds([]);
      showToast(`${selectedIds.length} products updated (${action}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bulk action failed.");
    } finally {
      setBulkBusy(false);
    }
  };

  const exportSourcingCsv = () => {
    const headers = [
      "S.No",
      "Product Name",
      "Type",
      "Category",
      "Platform (Where to Order)",
      "Platform Price (INR)",
      "Our Selling Price (INR)",
      "Net Profit (INR)",
      "Margin (%)",
      "Product Link",
      "Status",
      "Last Checked",
    ];
    const rows = filteredDropship.map((p, i) => {
      const sell = Number(p.salePrice ?? p.price ?? 0);
      const cost = Number(p.supplierCost ?? 0);
      const profit = sell - cost;
      const margin = sell > 0 ? Math.round((profit / sell) * 100) : 0;
      return [
        p.serialCode || `DS${String(i + 1).padStart(2, "0")}`,
        p.name || p.title || "",
        p.productType || "Physical",
        categories[p.category || ""]?.name || p.category || "",
        p.supplierPlatform || "Manual",
        cost,
        sell,
        profit,
        `${margin}%`,
        p.supplierUrl || "",
        p.active === false ? "HIDDEN" : "LIVE",
        p.lastCheckedAt ? p.lastCheckedAt.slice(0, 10) : "Never",
      ]
        .map(csvCell)
        .join(",");
    });
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lenka-sourcing-sheet-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Excel Sourcing Sheet exported!");
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredDropship.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredDropship.map((p) => p.id));
    }
  };

  return (
    <div className="space-y-6 text-[var(--admin-text)]">
      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--admin-success-text)]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--admin-danger-text)]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Quick Top Stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
            Catalog Items
          </p>
          <p className="mt-1 text-2xl font-bold">{summary.total}</p>
        </div>
        <div className="rounded-2xl border border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-success-text)]">
            Live on Website
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--admin-success-text)]">
            {summary.live}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
            Avg. Profit / Item
          </p>
          <p className="mt-1 text-2xl font-bold">₹{summary.avgProfit}</p>
        </div>
        <div
          className={`rounded-2xl border p-4 ${
            summary.lowMargin > 0
              ? "border-amber-400/50 bg-amber-500/10"
              : "border-[var(--admin-border)] bg-[var(--admin-surface)]"
          }`}
        >
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
            Low-Margin Alerts
          </p>
          <p
            className={`mt-1 text-2xl font-bold ${
              summary.lowMargin > 0 ? "text-amber-400" : ""
            }`}
          >
            {summary.lowMargin}
          </p>
        </div>
      </div>

      {/* TOP ROW: Simple Product Launch Form + Custom Categories */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* LEFT: Clean Simple Launch Form */}
        <form
          onSubmit={handleSaveProduct}
          className="space-y-3 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-5 lg:col-span-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold">
                {editingId ? "Edit Catalog Product" : "Add New Catalog Product"}
              </h3>
              <p className="text-[11px] text-[var(--admin-muted)]">
                Private sourcing note stays admin-only — customers only see{" "}
                <strong>LENKA STORES</strong> branding.
              </p>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="cursor-pointer rounded-lg border border-[var(--admin-border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--admin-muted)] hover:opacity-80"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Product Name *"
              className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs outline-none focus:border-[var(--admin-accent)] sm:col-span-2"
            />
            <input
              value={productType}
              onChange={(e) => setProductType(e.target.value)}
              placeholder="Type (e.g. Gadget, Lamp)"
              className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs outline-none"
            >
              {Object.entries(categories).map(([slug, cat]) => (
                <option key={slug} value={slug}>
                  {cat.name}
                </option>
              ))}
            </select>

            <div>
              <input
                list="platform-presets"
                value={supplierPlatform}
                onChange={(e) => setSupplierPlatform(e.target.value)}
                placeholder="Platform (e.g. Meesho, Amazon)"
                className="w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs outline-none focus:border-[var(--admin-accent)]"
              />
              <datalist id="platform-presets">
                {PLATFORM_SUGGESTIONS.map((pl) => (
                  <option key={pl} value={pl} />
                ))}
              </datalist>
            </div>

            <input
              value={supplierUrl}
              onChange={(e) => setSupplierUrl(e.target.value)}
              placeholder="Platform Product Link (optional)"
              className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <input
              type="number"
              min="0"
              value={supplierCost}
              onChange={(e) => setSupplierCost(e.target.value)}
              placeholder="Platform Price (₹)"
              className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs outline-none"
            />
            <input
              required
              type="number"
              min="1"
              value={sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
              placeholder="Our Selling Price (₹) *"
              className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs font-semibold outline-none focus:border-[var(--admin-accent)]"
            />
            <input
              type="number"
              min="0"
              value={comparePrice}
              onChange={(e) => setComparePrice(e.target.value)}
              placeholder="MRP / Strike Price (₹)"
              className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs outline-none"
            />
            <input
              value={shipDays}
              onChange={(e) => setShipDays(e.target.value)}
              placeholder="Delivery (e.g. 5–8 Days)"
              className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs outline-none"
            />
          </div>

          {/* Crisp 1-line Live Profit Preview */}
          {(formSell > 0 || formCost > 0) && (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                formCost > 0 && (formProfit < 100 || formMargin < 15)
                  ? "border-rose-500/40 bg-rose-500/10 text-rose-400"
                  : "border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] text-[var(--admin-success-text)]"
              }`}
            >
              <span>
                Platform ₹{formCost} → Our Price ₹{formSell}
              </span>
              <span>
                Net Profit: ₹{formProfit} ({formMargin}%)
              </span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="Product Image URL"
              className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs outline-none"
            />
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short product description..."
              className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span>Visible on website (when Dropship / Hybrid mode is ON)</span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--admin-accent)] px-5 py-2.5 text-xs font-bold text-[var(--admin-accent-text)] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              {saving
                ? "Saving..."
                : editingId
                  ? "Save Changes"
                  : "Add to Sourcing Sheet"}
            </button>
          </div>
        </form>

        {/* RIGHT: Custom Categories */}
        <div className="space-y-3 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4 lg:col-span-4">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--admin-muted)]">
            <Layers className="h-3.5 w-3.5" />
            Custom Categories
          </p>
          <form onSubmit={handleAddCategory} className="flex gap-2">
            <input
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New category..."
              className="flex-1 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs outline-none focus:border-[var(--admin-accent)]"
            />
            <button
              type="submit"
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[var(--admin-accent)] px-3 py-2 text-xs font-bold text-[var(--admin-accent-text)]"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>
          <div className="max-h-[260px] space-y-1.5 overflow-y-auto pr-1">
            {Object.entries(categories).map(([slug, cat]) => (
              <div
                key={slug}
                className="flex items-center justify-between rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs"
              >
                <span className="truncate font-semibold">{cat.name}</span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleToggleCategory(slug)}
                    className={`cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                      cat.active
                        ? "border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] text-[var(--admin-success-text)]"
                        : "border-[var(--admin-border)] text-[var(--admin-muted)]"
                    }`}
                  >
                    {cat.active ? "LIVE" : "HIDDEN"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(slug)}
                    className="cursor-pointer rounded p-1 text-rose-400 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* BOTTOM: DEDICATED ALWAYS-VISIBLE EXCEL-STYLE SOURCING SHEET */}
      <div className="space-y-4 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold">
                Private Sourcing Sheet (Excel View — Admin Only)
              </h3>
              <p className="text-[11px] text-[var(--admin-muted)]">
                Check platform, cost, and open link directly whenever an order
                arrives. Never visible to customers.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={exportSourcingCsv}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-400"
          >
            <Download className="h-3.5 w-3.5" />
            Download Excel (CSV)
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search S.No, product, platform, category..."
              className="w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] py-2 pl-8 pr-3 text-xs outline-none"
            />
          </div>

          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs"
          >
            <option value="ALL">All Platforms</option>
            {platformOptions.map((pl) => (
              <option key={pl} value={pl}>
                {pl}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs"
          >
            <option value="ALL">All Categories</option>
            {Object.entries(categories).map(([slug, cat]) => (
              <option key={slug} value={slug}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs">
            <span className="font-bold">{selectedIds.length} selected:</span>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkSelected("SHOW")}
              className="cursor-pointer rounded-lg border border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--admin-success-text)]"
            >
              Show Live
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkSelected("HIDE")}
              className="cursor-pointer rounded-lg border border-[var(--admin-border)] px-2.5 py-1 text-[11px] font-bold"
            >
              Hide
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkSelected("DELETE")}
              className="cursor-pointer rounded-lg border border-rose-500/40 px-2.5 py-1 text-[11px] font-bold text-rose-400"
            >
              Delete
            </button>
          </div>
        )}

        {/* Excel-Like Grid Table */}
        <div className="overflow-x-auto rounded-xl border border-[var(--admin-border)]">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
              <tr>
                <th className="w-9 border-r border-[var(--admin-border)] p-2.5 text-center">
                  <input
                    type="checkbox"
                    checked={
                      filteredDropship.length > 0 &&
                      selectedIds.length === filteredDropship.length
                    }
                    onChange={toggleSelectAll}
                  />
                </th>
                <th className="border-r border-[var(--admin-border)] p-2.5">
                  S.No
                </th>
                <th className="border-r border-[var(--admin-border)] p-2.5">
                  Product Name
                </th>
                <th className="border-r border-[var(--admin-border)] p-2.5">
                  Type
                </th>
                <th className="border-r border-[var(--admin-border)] p-2.5">
                  Category
                </th>
                <th className="border-r border-[var(--admin-border)] p-2.5">
                  Platform (Order From)
                </th>
                <th className="border-r border-[var(--admin-border)] p-2.5 text-right">
                  Platform ₹
                </th>
                <th className="border-r border-[var(--admin-border)] p-2.5 text-right">
                  Our Price ₹
                </th>
                <th className="border-r border-[var(--admin-border)] p-2.5 text-right">
                  Profit
                </th>
                <th className="border-r border-[var(--admin-border)] p-2.5">
                  Checked
                </th>
                <th className="border-r border-[var(--admin-border)] p-2.5">
                  Status
                </th>
                <th className="p-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-border)]">
              {filteredDropship.length === 0 ? (
                <tr>
                  <td
                    colSpan={12}
                    className="p-8 text-center text-[var(--admin-muted)]"
                  >
                    <Package className="mx-auto mb-2 h-6 w-6 opacity-40" />
                    No products in your Sourcing Sheet yet. Add one above!
                  </td>
                </tr>
              ) : (
                filteredDropship.map((p, idx) => {
                  const sell = Number(p.salePrice ?? p.price ?? 0);
                  const cost = Number(p.supplierCost ?? 0);
                  const profit = sell - cost;
                  const margin = sell > 0 ? Math.round((profit / sell) * 100) : 0;
                  const checkedDays = daysAgo(p.lastCheckedAt);
                  const stale = checkedDays === null || checkedDays >= 7;
                  const lowMargin = cost > 0 && (profit < 100 || margin < 15);
                  return (
                    <tr
                      key={p.id}
                      className="transition hover:bg-[var(--admin-surface-2)]/60"
                    >
                      <td className="border-r border-[var(--admin-border)] p-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(p.id)}
                          onChange={() => toggleSelect(p.id)}
                        />
                      </td>
                      <td className="border-r border-[var(--admin-border)] p-2.5 font-mono font-bold">
                        {p.serialCode || `DS${String(idx + 1).padStart(2, "0")}`}
                      </td>
                      <td className="max-w-[200px] truncate border-r border-[var(--admin-border)] p-2.5 font-semibold">
                        <div className="flex items-center gap-2">
                          {(p.image || p.images?.[0]) && (
                            <img
                              src={p.image || p.images?.[0]}
                              alt=""
                              className="h-7 w-7 shrink-0 rounded-md border border-[var(--admin-border)] object-cover"
                            />
                          )}
                          <span className="truncate">
                            {p.name || p.title}
                          </span>
                        </div>
                      </td>
                      <td className="border-r border-[var(--admin-border)] p-2.5 text-[var(--admin-muted)]">
                        {p.productType || "Physical"}
                      </td>
                      <td className="border-r border-[var(--admin-border)] p-2.5 text-[var(--admin-muted)]">
                        {categories[p.category || ""]?.name || p.category}
                      </td>
                      <td className="border-r border-[var(--admin-border)] p-2.5 font-semibold">
                        <div className="flex items-center gap-1.5">
                          <span>{p.supplierPlatform || "Manual"}</span>
                          {p.supplierUrl && (
                            <a
                              href={p.supplierUrl}
                              target="_blank"
                              rel="noreferrer"
                              title="Open platform product link"
                              className="inline-flex items-center gap-0.5 rounded bg-[var(--admin-accent)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--admin-accent-text)]"
                            >
                              Open <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="border-r border-[var(--admin-border)] p-2.5 text-right font-mono">
                        ₹{cost}
                      </td>
                      <td className="border-r border-[var(--admin-border)] p-2.5 text-right font-mono font-bold">
                        ₹{sell}
                      </td>
                      <td
                        className={`border-r border-[var(--admin-border)] p-2.5 text-right font-mono font-bold ${
                          lowMargin
                            ? "text-rose-400"
                            : "text-[var(--admin-success-text)]"
                        }`}
                      >
                        ₹{profit} ({margin}%)
                      </td>
                      <td className="border-r border-[var(--admin-border)] p-2.5">
                        <button
                          type="button"
                          onClick={() => markCheckedToday(p)}
                          title="Click to mark price & stock checked today"
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                            stale
                              ? "border-amber-400/50 bg-amber-500/15 text-amber-400"
                              : "border-[var(--admin-border)] text-[var(--admin-muted)]"
                          }`}
                        >
                          <RefreshCw className="h-2.5 w-2.5" />
                          {checkedDays === null ? "Check" : `${checkedDays}d ago`}
                        </button>
                      </td>
                      <td className="border-r border-[var(--admin-border)] p-2.5">
                        <button
                          type="button"
                          onClick={() => toggleProductActive(p)}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                            p.active === false
                              ? "border-[var(--admin-border)] text-[var(--admin-muted)]"
                              : "border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] text-[var(--admin-success-text)]"
                          }`}
                        >
                          {p.active === false ? (
                            <EyeOff className="h-2.5 w-2.5" />
                          ) : (
                            <Eye className="h-2.5 w-2.5" />
                          )}
                          {p.active === false ? "HIDDEN" : "LIVE"}
                        </button>
                      </td>
                      <td className="whitespace-nowrap p-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title="Edit"
                            onClick={() => startEdit(p)}
                            className="cursor-pointer rounded-lg border border-[var(--admin-border)] p-1.5 hover:bg-[var(--admin-surface-2)]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Clone as draft"
                            onClick={() => cloneProduct(p)}
                            className="cursor-pointer rounded-lg border border-[var(--admin-border)] p-1.5 hover:bg-[var(--admin-surface-2)]"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Delete"
                            onClick={() => deleteProduct(p.id)}
                            className="cursor-pointer rounded-lg border border-rose-500/30 p-1.5 text-rose-400 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
