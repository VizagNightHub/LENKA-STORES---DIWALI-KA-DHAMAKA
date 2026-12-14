"use client";

import { onAuthStateChanged } from "firebase/auth";
import {
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from "firebase/firestore";
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Printer,
  ShieldCheck,
  Smartphone,
  Tag,
  Upload,
  UserCheck,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { LenkaLogo } from "@/components/ui/LenkaLogo";
import { STORE_CONFIG } from "@/data/storeConfig";
import {
  calculateDeliveryFromKPHB,
  DEFAULT_RATES,
  DeliveryRates,
} from "@/lib/deliveryCalculator";
import { auth, db } from "@/lib/firebase";
import { printOrderInvoice } from "@/lib/printInvoice";

interface CartItem {
  id: string;
  name: string;
  price: number;
  qty?: number;
  quantity?: number;
  variant?: string;
}

type CouponType = "FLAT" | "PERCENT" | "FREE_DELIVERY" | "FREE_PACKING";

interface AppliedCoupon {
  code: string;
  type: CouponType;
  value: number;
  offerNote?: string | null;
}

function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxW = 720;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          return reject(new Error("Canvas error"));
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.65);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Image load failed"));
    };
    img.src = objectUrl;
  });
}

export default function CheckoutPage() {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartReady, setCartReady] = useState(false);
  const [rates, setRates] = useState<DeliveryRates>(DEFAULT_RATES);
  const [customerUid, setCustomerUid] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [altPhone, setAltPhone] = useState("");
  const [pincode, setPincode] = useState("");
  const [state, setState] = useState<string>(STORE_CONFIG.supportedStates[0]);
  const [district, setDistrict] = useState("");
  const [city, setCity] = useState("");
  const [streetRoad, setStreetRoad] = useState("");
  const [landmark, setLandmark] = useState("");
  const [address, setAddress] = useState("");

  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  const [couponMsg, setCouponMsg] = useState("");

  const [utr, setUtr] = useState("");
  const [screenshot, setScreenshot] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [orderId, setOrderId] = useState<string | null>(null);

  useEffect(() => {
    const syncCart = () => {
      try {
        const raw = localStorage.getItem("lenka_d27_cart");
        setCart(raw ? JSON.parse(raw) : []);
      } catch {
        setCart([]);
      } finally {
        setCartReady(true);
      }
    };

    syncCart();
    window.addEventListener("storage", syncCart);

    const unsubCharges = onSnapshot(
      doc(db, "settings", "charges"),
      (snap) => {
        if (snap.exists()) {
          setRates({ ...DEFAULT_RATES, ...(snap.data() as Partial<DeliveryRates>) });
        }
      },
      () => {
        // Keep default rates on network error
      }
    );

    const unsubAuth = onAuthStateChanged(auth, async (u) => {
      if (u && u.email?.endsWith("@users.lenkastore.in")) {
        setCustomerUid(u.uid);
        try {
          const snap = await getDoc(doc(db, "customers", u.uid));
          if (snap.exists()) {
            const d = snap.data();
            if (d.name) setName((prev) => prev || d.name);
            if (d.phone) setPhone((prev) => prev || d.phone);
            if (d.pincode) setPincode((prev) => prev || d.pincode);
            if (d.state) setState(d.state);
            if (d.district) setDistrict((prev) => prev || d.district);
            if (d.city) setCity((prev) => prev || d.city);
            if (d.streetRoad) setStreetRoad((prev) => prev || d.streetRoad);
            if (d.landmark) setLandmark((prev) => prev || d.landmark);
            if (d.address) setAddress((prev) => prev || d.address);
          }
        } catch {
          // Ignore profile autofill errors
        }
      }
    });

    return () => {
      window.removeEventListener("storage", syncCart);
      unsubCharges();
      unsubAuth();
    };
  }, []);

  const getItemQty = (item: CartItem) => Number(item.qty ?? item.quantity ?? 1);

  const subtotal = cart.reduce((s, item) => s + item.price * getItemQty(item), 0);
  const packingCharge = cart.length > 0 ? rates.packingCharge : 0;
  const deliveryInfo = calculateDeliveryFromKPHB(pincode, rates);
  const deliveryCharge = cart.length > 0 && deliveryInfo.valid ? deliveryInfo.charge : 0;

  let discountAmount = 0;
  if (appliedCoupon) {
    if (appliedCoupon.type === "FREE_DELIVERY") {
      discountAmount = deliveryCharge;
    } else if (appliedCoupon.type === "FREE_PACKING") {
      discountAmount = packingCharge;
    } else if (appliedCoupon.type === "PERCENT") {
      discountAmount = Math.round((subtotal * Math.min(100, appliedCoupon.value)) / 100);
    } else {
      discountAmount = appliedCoupon.value;
    }
  }

  const grandTotal = Math.max(1, subtotal + packingCharge + deliveryCharge - discountAmount);

  const upiLink = `upi://pay?pa=${encodeURIComponent(STORE_CONFIG.upiId)}&pn=${encodeURIComponent(
    STORE_CONFIG.businessName
  )}&am=${grandTotal}&cu=INR&tn=${encodeURIComponent("Lenka Store Pre-Book")}`;

  const copyUpi = () => {
    navigator.clipboard.writeText(STORE_CONFIG.upiId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleApplyCoupon = async () => {
    const clean = couponInput.trim().toUpperCase().replace(/\s+/g, "");
    setCouponMsg("");
    if (!clean) return;
    try {
      const snap = await getDoc(doc(db, "coupons", clean));
      if (!snap.exists() || !snap.data().active) {
        setAppliedCoupon(null);
        setCouponMsg("Invalid or inactive coupon code.");
        return;
      }
      const data = snap.data();
      const cType = (data.type as CouponType) || "FLAT";
      const val = Number(data.discount ?? data.discountAmount ?? 0);
      const note = (data.offerNote as string) || null;

      setAppliedCoupon({ code: clean, type: cType, value: val, offerNote: note });

      let label = `₹${val.toLocaleString("en-IN")} off`;
      if (cType === "FREE_DELIVERY") label = "Free Delivery applied";
      else if (cType === "FREE_PACKING") label = "Free Packaging applied";
      else if (cType === "PERCENT") label = `${val}% off products`;

      setCouponMsg(note ? `${clean}: ${label} + ${note}` : `${clean}: ${label}`);
    } catch {
      setCouponMsg("Could not verify coupon right now.");
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImage(file);
      setScreenshot(compressed);
      setError("");
    } catch {
      setError("Could not read screenshot. Please try another image.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const cleanUtr = utr.trim();
    if (!name.trim() || !/^\d{10}$/.test(phone.trim())) {
      setError("Enter your full name and a valid 10-digit mobile number.");
      return;
    }
    if (altPhone.trim() && !/^\d{10}$/.test(altPhone.trim())) {
      setError("Alternative mobile number must be 10 digits.");
      return;
    }
    if (!deliveryInfo.valid) {
      setError("Enter a valid 6-digit delivery pincode to calculate delivery charge.");
      return;
    }
    if (!district.trim() || !city.trim() || !streetRoad.trim() || !address.trim()) {
      setError("Complete District, City, Street/Road No., and House/Door address.");
      return;
    }
    if (!/^\d{12}$/.test(cleanUtr)) {
      setError("Enter a valid 12-digit UPI UTR / Reference number.");
      return;
    }
    if (!screenshot) {
      setError("Please upload your UPI payment screenshot.");
      return;
    }

    setLoading(true);
    try {
      const newOrderId = `D27-${Date.now().toString().slice(-6)}`;
      const utrRef = doc(db, "used_utrs", cleanUtr);
      const orderRef = doc(db, "orders", newOrderId);

      const txPromise = runTransaction(db, async (tx) => {
        const utrSnap = await tx.get(utrRef);
        if (utrSnap.exists()) {
          throw new Error("UTR_USED");
        }

        const productUpdates: {
          ref: ReturnType<typeof doc>;
          variants: { label: string; stock: number }[];
        }[] = [];

        for (const item of cart) {
          if (!item.variant) continue;
          const prodRef = doc(db, "products", item.id);
          const prodSnap = await tx.get(prodRef);
          if (!prodSnap.exists()) continue;

          const data = prodSnap.data();
          if (!Array.isArray(data.variants)) continue;

          const qty = getItemQty(item);
          const updatedVariants = data.variants.map(
            (v: { label: string; stock: number }) => {
              if (v.label === item.variant) {
                if (v.stock < qty) {
                  throw new Error(`OUT_OF_STOCK:${item.name} (${item.variant})`);
                }
                return { ...v, stock: v.stock - qty };
              }
              return v;
            }
          );
          productUpdates.push({ ref: prodRef, variants: updatedVariants });
        }

        for (const u of productUpdates) {
          tx.update(u.ref, { variants: u.variants });
        }

        tx.set(utrRef, {
          orderId: newOrderId,
          createdAt: serverTimestamp(),
        });

        tx.set(orderRef, {
          orderId: newOrderId,
          customerUid: customerUid || null,
          customerName: name.trim(),
          phone: phone.trim(),
          altPhone: altPhone.trim() || null,
          pincode: pincode.trim(),
          state,
          district: district.trim(),
          city: city.trim(),
          streetRoad: streetRoad.trim(),
          landmark: landmark.trim() || null,
          address: address.trim(),
          items: cart.map((c) => ({
            id: c.id,
            name: c.name,
            price: c.price,
            quantity: getItemQty(c),
            variant: c.variant || null,
          })),
          subtotal,
          packingCharge,
          deliveryCharge,
          couponCode: appliedCoupon ? appliedCoupon.code : null,
          couponOfferNote: appliedCoupon?.offerNote || null,
          discountAmount,
          totalAmount: grandTotal,
          utr: cleanUtr,
          screenshot,
          status: "PENDING_VERIFICATION",
          createdAt: serverTimestamp(),
        });
      });

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("TIMEOUT")), 15000)
      );

      await Promise.race([txPromise, timeoutPromise]);

      localStorage.removeItem("lenka_d27_cart");
      window.dispatchEvent(new Event("storage"));
      setOrderId(newOrderId);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "UTR_USED") {
        setError("This UTR number has already been used. Duplicate UTRs are blocked.");
      } else if (msg.startsWith("OUT_OF_STOCK:")) {
        setError(`${msg.replace("OUT_OF_STOCK:", "")} just went out of stock.`);
      } else if (msg === "TIMEOUT") {
        setError("Connection timed out. Please check your internet and click Submit Order again.");
      } else {
        setError("Could not save order. Please check connection and try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  if (orderId) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#101316] px-4 text-[#F8F6FA]">
        <div className="max-w-md rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-8 text-center shadow-[0_12px_36px_rgba(43,11,61,0.45)]">
          <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-400" />
          <h1 className="mt-4 text-2xl font-bold text-[#F8F6FA]">Pre-Booking Received!</h1>
          <p className="mt-2 text-sm text-[#C4B8CC]">
            Order ID: <span className="font-mono font-bold text-[#F8F6FA]">{orderId}</span>
          </p>
          <p className="mt-3 text-xs text-[#C4B8CC]/85">
            Your UTR ({utr}) and payment screenshot are saved. Our team will verify your payment and confirm your order shortly.
          </p>
          <button
            type="button"
            onClick={() =>
              printOrderInvoice({
                orderId,
                customerName: name,
                phone,
                addressText: [address, streetRoad, landmark, city, district, state, pincode]
                  .filter(Boolean)
                  .join(", "),
                items: cart,
                subtotal,
                packingCharge,
                deliveryCharge,
                discountAmount,
                couponCode: appliedCoupon?.code || null,
                totalAmount: grandTotal,
                utr,
                status: "PENDING_VERIFICATION",
              })
            }
            className="mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#472847] bg-[#101316] px-6 py-2.5 text-sm font-bold text-[#F8F6FA] transition hover:border-[#2B0B3D]"
          >
            <Printer className="h-4 w-4 text-[#C4B8CC]" />
            Download / Print Invoice
          </button>
          <Link
            href="/"
            className="mt-3 inline-flex w-full items-center justify-center rounded-full bg-[#2B0B3D] px-6 py-2.5 text-sm font-bold text-[#F8F6FA] border border-[#472847] hover:bg-[#3B1254]"
          >
            Back to Lenka Store
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#101316] px-4 py-8 text-[#F8F6FA] sm:px-8">
      <div className="mx-auto max-w-5xl">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#472847] bg-[#2E1A2E] px-4 py-3">
          <div className="flex items-center gap-4">
            <LenkaLogo compact />
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C4B8CC] hover:text-[#F8F6FA]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Store
            </Link>
          </div>
          <Link
            href="/account"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#472847] bg-[#101316] px-3.5 py-1.5 text-xs font-semibold text-[#F8F6FA] hover:border-[#2B0B3D]"
          >
            <UserCheck className="h-3.5 w-3.5 text-[#C4B8CC]" />
            {customerUid ? "Profile Auto-Filled ✓" : "Login to Auto-Fill (Optional)"}
          </Link>
        </div>

        <h1 className="mt-6 text-2xl font-bold text-[#F8F6FA] sm:text-3xl">
          Prepaid UPI Checkout
        </h1>

        {!cartReady ? (
          <div className="mt-8 rounded-2xl border border-[#472847] bg-[#2E1A2E] p-8 text-center text-sm text-[#C4B8CC]">
            Loading your cart...
          </div>
        ) : cart.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-[#472847] bg-[#2E1A2E] p-8 text-center shadow-sm">
            <p className="text-sm text-[#C4B8CC]">Your cart is empty.</p>
            <Link
              href="/"
              className="mt-4 inline-block rounded-full border border-[#472847] bg-[#2B0B3D] px-6 py-2.5 text-sm font-bold text-[#F8F6FA] hover:bg-[#3B1254]"
            >
              Browse Store
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 grid gap-6 lg:grid-cols-12">
            {/* Left: Delivery Details */}
            <div className="space-y-4 rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-6 shadow-md lg:col-span-7">
              <h2 className="text-lg font-bold text-[#F8F6FA]">1. Delivery Details</h2>

              <input
                type="text"
                placeholder="Full Name *"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-3 text-sm text-[#F8F6FA] placeholder-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <input
                  type="tel"
                  maxLength={10}
                  placeholder="10-Digit WhatsApp / Mobile *"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                  className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-3 text-sm text-[#F8F6FA] placeholder-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
                />
                <input
                  type="tel"
                  maxLength={10}
                  placeholder="Alternative Mobile Number"
                  value={altPhone}
                  onChange={(e) => setAltPhone(e.target.value.replace(/\D/g, ""))}
                  className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-3 text-sm text-[#F8F6FA] placeholder-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="6-Digit Pincode * (e.g. 500072)"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))}
                    className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-3 font-mono text-sm text-[#F8F6FA] placeholder-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
                  />
                  {pincode.length === 6 && (
                    <p className="mt-1 text-[11px] font-semibold text-[#C4B8CC]">
                      Zone: {deliveryInfo.zoneLabel} (₹{deliveryInfo.charge})
                    </p>
                  )}
                </div>
                <select
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-3 text-sm text-[#F8F6FA] outline-none focus:border-[#C4B8CC]"
                >
                  {STORE_CONFIG.supportedStates.map((st) => (
                    <option key={st} value={st} className="bg-[#101316] text-[#F8F6FA]">
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="District *"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-3 text-sm text-[#F8F6FA] placeholder-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
                />
                <input
                  type="text"
                  placeholder="City / Town *"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-3 text-sm text-[#F8F6FA] placeholder-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="Street Name & Road Number *"
                  value={streetRoad}
                  onChange={(e) => setStreetRoad(e.target.value)}
                  className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-3 text-sm text-[#F8F6FA] placeholder-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
                />
                <input
                  type="text"
                  placeholder="Nearby Landmark (e.g. Near Temple)"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-3 text-sm text-[#F8F6FA] placeholder-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
                />
              </div>

              <textarea
                rows={2}
                placeholder="House / Flat / Door No. & Colony *"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-3 text-sm text-[#F8F6FA] placeholder-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
              />
            </div>

            {/* Right: Totals + Coupon + Pay */}
            <div className="space-y-5 rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-6 shadow-md lg:col-span-5">
              <h2 className="text-lg font-bold text-[#F8F6FA]">2. Summary, Coupon &amp; Pay</h2>

              <div className="space-y-2 border-b border-[#472847] pb-4 text-xs">
                {cart.map((c, idx) => (
                  <div key={`${c.id}-${c.variant || idx}`} className="flex justify-between font-medium text-[#F8F6FA]">
                    <span>
                      {c.name}
                      {c.variant ? ` (${c.variant})` : ""} × {getItemQty(c)}
                    </span>
                    <span>₹{(c.price * getItemQty(c)).toLocaleString("en-IN")}</span>
                  </div>
                ))}
                <div className="flex justify-between pt-2 text-[#C4B8CC]">
                  <span>Products Subtotal</span>
                  <span>₹{subtotal.toLocaleString("en-IN")}</span>
                </div>
                <div className="flex justify-between text-[#C4B8CC]">
                  <span>Packing Charges</span>
                  <span>₹{packingCharge.toLocaleString("en-IN")}</span>
                </div>
                <div className="flex justify-between text-[#C4B8CC]">
                  <span>Delivery Charges</span>
                  <span>
                    {deliveryInfo.valid ? `₹${deliveryCharge.toLocaleString("en-IN")}` : "Enter pincode"}
                  </span>
                </div>
                {appliedCoupon && (
                  <div className="flex justify-between font-semibold text-emerald-400">
                    <span>
                      Coupon ({appliedCoupon.code})
                      {appliedCoupon.offerNote ? ` • ${appliedCoupon.offerNote}` : ""}
                    </span>
                    <span>-₹{discountAmount.toLocaleString("en-IN")}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[#472847] pt-2.5 text-base font-bold text-[#F8F6FA]">
                  <span>Grand Total</span>
                  <span>₹{grandTotal.toLocaleString("en-IN")}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#C4B8CC]" />
                    <input
                      type="text"
                      placeholder="Coupon Code"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      className="w-full rounded-xl border border-[#472847] bg-[#101316] py-2.5 pl-9 pr-3 font-mono text-xs uppercase text-[#F8F6FA] placeholder-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    className="cursor-pointer rounded-xl border border-[#472847] bg-[#2B0B3D] px-4 text-xs font-bold text-[#F8F6FA] hover:bg-[#3B1254]"
                  >
                    Apply
                  </button>
                </div>
                {couponMsg && (
                  <p className={`text-[11px] font-medium ${appliedCoupon ? "text-emerald-400" : "text-rose-400"}`}>
                    {couponMsg}
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-[#472847] bg-[#101316] p-4 text-xs">
                <p className="text-[#C4B8CC]">Step 1: Pay via UPI to:</p>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-[#F8F6FA]">
                    {STORE_CONFIG.upiId}
                  </span>
                  <button
                    type="button"
                    onClick={copyUpi}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#472847] bg-[#2E1A2E] px-2.5 py-1 font-medium text-[#F8F6FA] hover:border-[#C4B8CC]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
                <a
                  href={upiLink}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-[#472847] bg-[#2B0B3D] py-2.5 font-semibold text-[#F8F6FA] hover:bg-[#3B1254]"
                >
                  <Smartphone className="h-4 w-4" />
                  Open UPI App to Pay ₹{grandTotal.toLocaleString("en-IN")}
                </a>
                <p className="mt-2.5 text-[11px] font-medium text-[#C4B8CC]/85">
                  Important: After paying, take a screenshot of the payment receipt and upload it below.
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#C4B8CC]">
                  Step 2: 12-Digit UTR / UPI Reference Number
                </label>
                <input
                  type="text"
                  maxLength={12}
                  placeholder="e.g. 432198765432"
                  value={utr}
                  onChange={(e) => setUtr(e.target.value.replace(/\D/g, ""))}
                  className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-3 font-mono text-sm tracking-widest text-[#F8F6FA] placeholder-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#C4B8CC]">
                  Step 3: Upload Payment Screenshot
                </label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#472847] bg-[#101316] px-4 py-3 text-xs font-medium text-[#F8F6FA] hover:border-[#C4B8CC]">
                  <Upload className="h-4 w-4 text-[#C4B8CC]" />
                  <span>{screenshot ? "Screenshot Uploaded ✓ (Change)" : "Choose Payment Screenshot"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              {error && <p className="text-xs font-medium text-rose-400">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#472847] bg-[#2B0B3D] py-3.5 text-sm font-bold text-[#F8F6FA] shadow-lg transition hover:bg-[#3B1254] disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" />
                {loading ? "Saving Order..." : `Submit Order (₹${grandTotal.toLocaleString("en-IN")})`}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
