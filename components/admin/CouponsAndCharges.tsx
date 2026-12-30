"use client";

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { Pencil, Plus, Save, Tag, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { adminDb as db } from "@/lib/firebase";

export type CouponType = "FLAT" | "PERCENT" | "FREE_DELIVERY" | "FREE_PACKING";

interface CouponRecord {
  id: string;
  code: string;
  type?: CouponType;
  discount?: number;
  discountAmount?: number;
  discountPercent?: number;
  offerNote?: string;
  active: boolean;
}

const DEFAULT_CHARGES = {
  packingCharge: 50,
  hyderabadLocal: 79,
  telanganaNear: 149,
  telanganaRest: 199,
  apCentral: 249,
  apNorthVizag: 299,
  southIndia: 249,
  restOfIndia: 349,
};

function getCouponValue(c: CouponRecord): number {
  return Number(c.discount ?? c.discountAmount ?? c.discountPercent ?? 0);
}

export const CouponsAndCharges = () => {
  const [charges, setCharges] = useState(DEFAULT_CHARGES);
  const [savingCharges, setSavingCharges] = useState(false);
  const [chargesMsg, setChargesMsg] = useState("");
  const [chargesErr, setChargesErr] = useState(false);

  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [couponType, setCouponType] = useState<CouponType>("FLAT");
  const [discountVal, setDiscountVal] = useState("");
  const [offerNote, setOfferNote] = useState("");
  const [savingCoupon, setSavingCoupon] = useState(false);
  const [couponMsg, setCouponMsg] = useState("");
  const [couponErr, setCouponErr] = useState(false);

  useEffect(() => {
    const loadCharges = async () => {
      try {
        const snap = await getDoc(doc(db, "settings", "charges"));
        if (snap.exists()) {
          setCharges({ ...DEFAULT_CHARGES, ...snap.data() });
        }
      } catch {
        // Keep defaults on error
      }
    };
    loadCharges();

    const unsub = onSnapshot(
      collection(db, "coupons"),
      (snap) => {
        setCoupons(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CouponRecord, "id">),
          }))
        );
      },
      () => {
        // Ignore listener error
      }
    );

    return () => unsub();
  }, []);

  const handleSaveCharges = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCharges(true);
    setChargesMsg("");
    setChargesErr(false);
    try {
      await setDoc(
        doc(db, "settings", "charges"),
        {
          packingCharge: Number(charges.packingCharge) || 0,
          hyderabadLocal: Number(charges.hyderabadLocal) || 0,
          telanganaNear: Number(charges.telanganaNear) || 0,
          telanganaRest: Number(charges.telanganaRest) || 0,
          apCentral: Number(charges.apCentral) || 0,
          apNorthVizag: Number(charges.apNorthVizag) || 0,
          southIndia: Number(charges.southIndia) || 0,
          restOfIndia: Number(charges.restOfIndia) || 0,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setChargesMsg("Charges saved!");
    } catch {
      setChargesErr(true);
      setChargesMsg("Failed to save charges. Please retry.");
    } finally {
      setSavingCharges(false);
    }
  };

  const resetCouponForm = () => {
    setEditingCode(null);
    setCode("");
    setCouponType("FLAT");
    setDiscountVal("");
    setOfferNote("");
  };

  const startEditCoupon = (c: CouponRecord) => {
    setEditingCode(c.id);
    setCode(c.code || c.id);
    setCouponType(c.type || "FLAT");
    setDiscountVal(String(getCouponValue(c) || ""));
    setOfferNote(c.offerNote || "");
    setCouponMsg("");
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponMsg("");
    setCouponErr(false);

    const cleanCode = code.trim().toUpperCase().replace(/\s+/g, "");
    if (!cleanCode) return;

    const needsValue = couponType === "FLAT" || couponType === "PERCENT";
    const numVal = needsValue ? Math.max(0, Number(discountVal) || 0) : 0;
    if (needsValue && numVal <= 0 && !offerNote.trim()) {
      setCouponErr(true);
      setCouponMsg("Enter a discount value or custom offer note.");
      return;
    }

    setSavingCoupon(true);
    try {
      await setDoc(
        doc(db, "coupons", cleanCode),
        {
          code: cleanCode,
          type: couponType,
          discount: couponType === "PERCENT" ? Math.min(100, numVal) : numVal,
          offerNote: offerNote.trim() || null,
          active: true,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setCouponMsg(
        editingCode
          ? `Coupon ${cleanCode} updated!`
          : `Coupon ${cleanCode} created & activated!`
      );
      resetCouponForm();
    } catch {
      setCouponErr(true);
      setCouponMsg("Failed to save coupon. Please retry.");
    } finally {
      setSavingCoupon(false);
    }
  };

  const toggleCouponActive = async (c: CouponRecord) => {
    setCouponMsg("");
    setCouponErr(false);
    try {
      await updateDoc(doc(db, "coupons", c.id), { active: !c.active });
    } catch {
      setCouponErr(true);
      setCouponMsg("Could not update coupon status.");
    }
  };

  const handleDeleteCoupon = async (id: string) => {
    setCouponMsg("");
    setCouponErr(false);
    try {
      await deleteDoc(doc(db, "coupons", id));
      setCouponMsg(`Coupon ${id} deleted.`);
    } catch {
      setCouponErr(true);
      setCouponMsg("Could not delete coupon. Please retry.");
    }
  };

  const formatCouponBadge = (c: CouponRecord) => {
    const t = c.type || "FLAT";
    const val = getCouponValue(c);
    let base = val > 0 ? `₹${val} off` : "Special offer";
    if (t === "FREE_DELIVERY") base = "Free Delivery (₹0 shipping)";
    else if (t === "FREE_PACKING") base = "Free Packaging (₹0 packing)";
    else if (t === "PERCENT") base = `${val}% off product total`;
    return c.offerNote ? `${base} • ${c.offerNote}` : base;
  };

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-12">
      {/* Packing & Delivery Charges */}
      <form
        onSubmit={handleSaveCharges}
        className="space-y-4 rounded-2xl border border-[#E5E5E7] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(17,17,17,0.04)] p-6 lg:col-span-5"
      >
        <h2 className="text-lg font-semibold text-[#111111]">
          Packing &amp; Delivery Charges (From KPHB)
        </h2>

        <div>
          <label className="mb-1 block text-xs text-[#52525B]">
            Packing Charges (₹)
          </label>
          <input
            type="number"
            min={0}
            value={charges.packingCharge}
            onChange={(e) =>
              setCharges({ ...charges, packingCharge: Number(e.target.value) })
            }
            className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-4 py-2.5 text-sm text-[#111111] outline-none focus:border-[#111111]"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs text-[#52525B]">
              Hyderabad (500xxx)
            </label>
            <input
              type="number"
              min={0}
              value={charges.hyderabadLocal}
              onChange={(e) =>
                setCharges({
                  ...charges,
                  hyderabadLocal: Number(e.target.value),
                })
              }
              className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-4 py-2.5 text-sm text-[#111111] outline-none focus:border-[#111111]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#52525B]">
              TS Outskirts
            </label>
            <input
              type="number"
              min={0}
              value={charges.telanganaNear}
              onChange={(e) =>
                setCharges({
                  ...charges,
                  telanganaNear: Number(e.target.value),
                })
              }
              className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-4 py-2.5 text-sm text-[#111111] outline-none focus:border-[#111111]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#52525B]">
              Rest of Telangana
            </label>
            <input
              type="number"
              min={0}
              value={charges.telanganaRest}
              onChange={(e) =>
                setCharges({
                  ...charges,
                  telanganaRest: Number(e.target.value),
                })
              }
              className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-4 py-2.5 text-sm text-[#111111] outline-none focus:border-[#111111]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#52525B]">
              AP Central/South
            </label>
            <input
              type="number"
              min={0}
              value={charges.apCentral}
              onChange={(e) =>
                setCharges({ ...charges, apCentral: Number(e.target.value) })
              }
              className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-4 py-2.5 text-sm text-[#111111] outline-none focus:border-[#111111]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#52525B]">
              Vizag &amp; North AP
            </label>
            <input
              type="number"
              min={0}
              value={charges.apNorthVizag}
              onChange={(e) =>
                setCharges({ ...charges, apNorthVizag: Number(e.target.value) })
              }
              className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-4 py-2.5 text-sm text-[#111111] outline-none focus:border-[#111111]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#52525B]">
              South India (KA/TN/KL)
            </label>
            <input
              type="number"
              min={0}
              value={charges.southIndia}
              onChange={(e) =>
                setCharges({ ...charges, southIndia: Number(e.target.value) })
              }
              className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-4 py-2.5 text-sm text-[#111111] outline-none focus:border-[#111111]"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs text-[#52525B]">
            Rest of India (Pan-India)
          </label>
          <input
            type="number"
            min={0}
            value={charges.restOfIndia}
            onChange={(e) =>
              setCharges({ ...charges, restOfIndia: Number(e.target.value) })
            }
            className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-4 py-2.5 text-sm text-[#111111] outline-none focus:border-[#111111]"
          />
        </div>

        {chargesMsg && (
          <p
            className={`text-xs font-semibold ${
              chargesErr ? "text-[#DC2626]" : "text-[#16A34A]"
            }`}
          >
            {chargesMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={savingCharges}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#111111] py-3 text-sm font-bold text-[#FFFFFF] hover:bg-[#27272A] disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {savingCharges ? "Saving..." : "Save Charges"}
        </button>
      </form>

      {/* Coupon Manager */}
      <div className="space-y-6 lg:col-span-7">
        <form
          onSubmit={handleSaveCoupon}
          className="space-y-4 rounded-2xl border border-[#E5E5E7] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(17,17,17,0.04)] p-6"
        >
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-[#111111]">
              <Tag className="h-5 w-5 text-[#111111]" />
              {editingCode
                ? `Edit Coupon: ${editingCode}`
                : "Create & Activate Coupon Code"}
            </h2>
            {editingCode && (
              <button
                type="button"
                onClick={resetCouponForm}
                className="inline-flex cursor-pointer items-center gap-1 text-xs text-[#DC2626] hover:underline"
              >
                <X className="h-3.5 w-3.5" /> Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { id: "FLAT", label: "Flat ₹ Off" },
              { id: "PERCENT", label: "% Percentage Off" },
              { id: "FREE_DELIVERY", label: "Free Delivery" },
              { id: "FREE_PACKING", label: "Free Packaging" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCouponType(opt.id as CouponType)}
                className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  couponType === opt.id
                    ? "border-[#111111] bg-[#111111] text-[#FFFFFF]"
                    : "border-[#D4D4D8] bg-[#FFFFFF] text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#111111]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              placeholder="COUPON CODE (E.G. FREEDELIVERY)"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              disabled={Boolean(editingCode)}
              required
              className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-4 py-3 text-sm uppercase text-[#111111] outline-none focus:border-[#111111] disabled:opacity-60"
            />

            {couponType === "FLAT" || couponType === "PERCENT" ? (
              <input
                type="number"
                min={0}
                max={couponType === "PERCENT" ? 100 : undefined}
                placeholder={
                  couponType === "PERCENT"
                    ? "Discount % (e.g. 15)"
                    : "Discount Amount (₹)"
                }
                value={discountVal}
                onChange={(e) => setDiscountVal(e.target.value)}
                className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-4 py-3 text-sm text-[#111111] outline-none focus:border-[#111111]"
              />
            ) : (
              <div className="flex items-center rounded-xl border border-emerald-500/20 bg-emerald-950/20 px-4 py-3 text-xs font-semibold text-[#15803D]">
                {couponType === "FREE_DELIVERY"
                  ? "Automatically sets Delivery Charge to ₹0"
                  : "Automatically sets Packaging Charge to ₹0"}
              </div>
            )}
          </div>

          <input
            type="text"
            placeholder="Custom Offer / Free Gift Note (Optional, e.g. Free Sparkler Box)"
            value={offerNote}
            onChange={(e) => setOfferNote(e.target.value)}
            className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-4 py-3 text-sm text-[#111111] outline-none focus:border-[#111111]"
          />

          {couponMsg && (
            <p
              className={`text-xs font-semibold ${
                couponErr ? "text-[#DC2626]" : "text-[#16A34A]"
              }`}
            >
              {couponMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={savingCoupon}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#111111] py-3 text-sm font-bold text-[#FFFFFF] hover:bg-[#27272A] disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {savingCoupon
              ? "Saving..."
              : editingCode
              ? "Update Coupon"
              : "Create & Activate Coupon"}
          </button>
        </form>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-[#52525B]">
            All Coupons ({coupons.length})
          </h3>
          {coupons.map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E5E7] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(17,17,17,0.04)] p-4"
            >
              <div>
                <p className="font-mono text-sm font-bold text-[#111111]">
                  {c.code || c.id}
                </p>
                <p className="text-xs text-[#52525B]">{formatCouponBadge(c)}</p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleCouponActive(c)}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold ${
                    c.active
                      ? "border border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]"
                      : "border border-[#E5E5E7] bg-[#F4F4F5] text-[#52525B]"
                  }`}
                >
                  {c.active ? "Active ✓" : "Paused"}
                </button>
                <button
                  type="button"
                  onClick={() => startEditCoupon(c)}
                  className="cursor-pointer rounded-lg border border-[#D4D4D8] bg-[#FFFFFF] p-2 text-[#111111] hover:bg-[#F4F4F5]"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteCoupon(c.id)}
                  className="cursor-pointer rounded-lg border border-red-500/20 bg-red-500/10 p-2 text-[#DC2626] hover:bg-red-500/20"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default CouponsAndCharges;
