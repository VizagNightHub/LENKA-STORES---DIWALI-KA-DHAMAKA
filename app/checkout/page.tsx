"use client";

import { NewtonsCradleLoader } from "@/components/ui/NewtonsCradleLoader";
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
  Check,
  CheckCircle2,
  Copy,
  HelpCircle,
  Loader2,
  LocateFixed,
  Lock,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Tag,
  Trash2,
  Upload,
  UserCheck,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { LenkaLogo } from "@/components/ui/LenkaLogo";
import { PayNowButton } from "@/components/ui/PayNowButton";
import { STORE_CONFIG } from "@/data/storeConfig";
import {
  calculateDeliveryFromKPHB,
  DEFAULT_RATES,
  DeliveryRates,
} from "@/lib/deliveryCalculator";
import { auth, db } from "@/lib/firebase";
import { printOrderInvoice } from "@/lib/printInvoice";
import {
  FIREWORKS_BOOKING_ENABLED,
  FIREWORKS_UNAVAILABLE_TITLE,
  isFireworksProduct,
} from "@/lib/storeGuards";

interface CartItem {
  id: string;
  name: string;
  price: number;
  qty?: number;
  quantity?: number;
  category?: string;
  variant?: string;
  image?: string;
}

type CouponType = "FLAT" | "PERCENT" | "FREE_DELIVERY" | "FREE_PACKING";

interface AppliedCoupon {
  code: string;
  type: CouponType;
  value: number;
  offerNote?: string | null;
}

const STATE_CODE_MAP: Record<string, string> = {
  "Andhra Pradesh": "AP",
  "Arunachal Pradesh": "AR",
  Assam: "AS",
  Bihar: "BR",
  Chhattisgarh: "CG",
  Goa: "GA",
  Gujarat: "GJ",
  Haryana: "HR",
  "Himachal Pradesh": "HP",
  Jharkhand: "JH",
  Karnataka: "KA",
  Kerala: "KL",
  "Madhya Pradesh": "MP",
  Maharashtra: "MH",
  Manipur: "MN",
  Meghalaya: "ML",
  Mizoram: "MZ",
  Nagaland: "NL",
  Odisha: "OD",
  Punjab: "PB",
  Rajasthan: "RJ",
  Sikkim: "SK",
  "Tamil Nadu": "TN",
  Telangana: "TS",
  Tripura: "TR",
  "Uttar Pradesh": "UP",
  Uttarakhand: "UK",
  "West Bengal": "WB",
  "Andaman and Nicobar Islands": "AN",
  Chandigarh: "CH",
  "Dadra and Nagar Haveli and Daman and Diu": "DN",
  Delhi: "DL",
  "Jammu and Kashmir": "JK",
  Ladakh: "LA",
  Lakshadweep: "LD",
  Puducherry: "PY",
};

function getStateCode(stateName: string): string {
  return (
    STATE_CODE_MAP[stateName] ||
    stateName
      .replace(/[^A-Za-z]/g, "")
      .slice(0, 2)
      .toUpperCase() ||
    "IN"
  );
}

function generateSixDigitRef(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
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
  const { updateQty } = useCart();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartReady, setCartReady] = useState(false);
  const [productImages, setProductImages] = useState<Record<string, string>>({});
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const fetchedImageIdsRef = useRef<Set<string>>(new Set());
  const [rates, setRates] = useState<DeliveryRates>(DEFAULT_RATES);
  const [customerUid, setCustomerUid] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [altPhone, setAltPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [acceptedPolicy, setAcceptedPolicy] = useState(false);
  const [pincode, setPincode] = useState("");
  const [state, setState] = useState<string>(STORE_CONFIG.supportedStates[0]);
  const [district, setDistrict] = useState("");
  const [city, setCity] = useState("");
  const [streetRoad, setStreetRoad] = useState("");
  const [landmark, setLandmark] = useState("");
  const [address, setAddress] = useState("");

  const [locating, setLocating] = useState(false);
  const [locMsg, setLocMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [geoCoords, setGeoCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);

  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  const [couponMsg, setCouponMsg] = useState("");

  const [utr, setUtr] = useState("");
  const [screenshot, setScreenshot] = useState<string>("");
  const [screenshotName, setScreenshotName] = useState<string>("");
  const screenshotInputRef = useRef<HTMLInputElement | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copiedAmt, setCopiedAmt] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [orderId, setOrderId] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<string>("PENDING_VERIFICATION");
  const [refSuffix, setRefSuffix] = useState<string>("000000");
  const [savedCartSnapshot, setSavedCartSnapshot] = useState<CartItem[]>([]);

  useEffect(() => {
    setRefSuffix(generateSixDigitRef());
  }, []);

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
      if (!u) return;
      if (u.email && !u.email.endsWith("@users.lenkastore.in")) {
        setCustomerEmail((prev) => prev || u.email || "");
      }
      try {
        const snap = await getDoc(doc(db, "customers", u.uid));
        if (snap.exists()) {
          setCustomerUid(u.uid);
          const d = snap.data();
          if (d.name) setName((prev) => prev || d.name);
          if (d.phone) setPhone((prev) => prev || d.phone);
          if (d.email && !String(d.email).endsWith("@users.lenkastore.in")) {
            setCustomerEmail((prev) => prev || String(d.email));
          }
          if (d.pincode) setPincode((prev) => prev || d.pincode);
          if (d.state && STORE_CONFIG.supportedStates.includes(d.state)) {
            setState(d.state);
          }
          if (d.district) setDistrict((prev) => prev || d.district);
          if (d.city) setCity((prev) => prev || d.city);
          if (d.streetRoad) setStreetRoad((prev) => prev || d.streetRoad);
          if (d.landmark) setLandmark((prev) => prev || d.landmark);
          if (d.address) setAddress((prev) => prev || d.address);
        }
      } catch {
        // Ignore profile autofill errors
      }
    });

    return () => {
      window.removeEventListener("storage", syncCart);
      unsubCharges();
      unsubAuth();
    };
  }, []);

  // Resolve real product thumbnail URLs from Firestore for items in the order
  useEffect(() => {
    const missingIds = Array.from(
      new Set(
        cart
          .map((item) => item.id)
          .filter((id) => Boolean(id) && !fetchedImageIdsRef.current.has(id))
      )
    );
    if (missingIds.length === 0) return;

    missingIds.forEach((id) => fetchedImageIdsRef.current.add(id));
    let cancelled = false;

    Promise.allSettled(
      missingIds.map(async (id) => {
        const snap = await getDoc(doc(db, "products", id));
        if (!snap.exists()) return null;
        const data = snap.data();
        const updates: Record<string, string> = {};

        const primaryImage =
          Array.isArray(data.images) && typeof data.images[0] === "string" && data.images[0].trim()
            ? data.images[0].trim()
            : typeof data.image === "string" && data.image.trim()
            ? data.image.trim()
            : "";

        if (primaryImage) {
          updates[id] = primaryImage;
        }

        if (Array.isArray(data.variants)) {
          for (const v of data.variants as { label?: string; image?: string }[]) {
            if (v?.label && typeof v.image === "string" && v.image.trim()) {
              updates[`${id}::${v.label}`] = v.image.trim();
            }
          }
        }

        return updates;
      })
    ).then((results) => {
      if (cancelled) return;
      const merged: Record<string, string> = {};
      for (const r of results) {
        if (r.status === "fulfilled" && r.value) {
          Object.assign(merged, r.value);
        }
      }
      if (Object.keys(merged).length > 0) {
        setProductImages((prev) => ({ ...prev, ...merged }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [cart]);

  // Watch submitted order status live (no refresh needed!)
  useEffect(() => {
    if (!orderId) return;
    const unsub = onSnapshot(
      doc(db, "orders", orderId),
      (snap) => {
        if (snap.exists()) {
          const st = snap.data().status;
          if (typeof st === "string") setLiveStatus(st);
        }
      },
      () => {
        // Ignore listener errors
      }
    );
    return () => unsub();
  }, [orderId]);

  const handleUseCurrentLocation = () => {
    setLocMsg(null);
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      setLocMsg({
        type: "err",
        text: "Live location is not supported on this browser. Please enter manually.",
      });
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setGeoCoords({ lat, lng });

        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
              lat
            )}&lon=${encodeURIComponent(lng)}&addressdetails=1&zoom=18`,
            {
              headers: {
                Accept: "application/json",
              },
            }
          );

          if (!res.ok) throw new Error("REVERSE_GEO_FAILED");
          const data = await res.json();
          const addr = (data?.address || {}) as Record<string, string | undefined>;

          const foundPin = String(addr.postcode || "")
            .replace(/\D/g, "")
            .slice(0, 6);
          if (foundPin.length === 6) setPincode(foundPin);

          const rawState = String(addr.state || "").trim();
          if (rawState) {
            const matchedState = STORE_CONFIG.supportedStates.find(
              (st) =>
                st.toLowerCase() === rawState.toLowerCase() ||
                rawState.toLowerCase().includes(st.toLowerCase()) ||
                st.toLowerCase().includes(rawState.toLowerCase())
            );
            if (matchedState) setState(matchedState);
          }

          const rawDistrict = String(
            addr.state_district || addr.county || addr.district || ""
          )
            .replace(/\s+district$/i, "")
            .trim();
          if (rawDistrict) setDistrict(rawDistrict);

          const rawCity = String(
            addr.city ||
              addr.town ||
              addr.village ||
              addr.municipality ||
              addr.suburb ||
              ""
          ).trim();
          if (rawCity) setCity(rawCity);

          const streetParts = Array.from(
            new Set(
              [addr.road, addr.residential, addr.neighbourhood, addr.suburb]
                .map((s) => String(s || "").trim())
                .filter(Boolean)
            )
          );
          if (streetParts.length > 0) {
            setStreetRoad(streetParts.join(", "));
          }

          const landmarkCandidate = String(
            addr.amenity ||
              addr.building ||
              addr.shop ||
              addr.leisure ||
              addr.tourism ||
              addr.neighbourhood ||
              ""
          ).trim();
          if (landmarkCandidate) {
            setLandmark((prev) =>
              prev.trim() ? prev : `Near ${landmarkCandidate}`
            );
          }

          setLocMsg({
            type: "ok",
            text: "Live location auto-filled! Please add your House / Flat / Door No. below.",
          });
        } catch {
          setLocMsg({
            type: "err",
            text: "GPS captured, but address lookup failed. Please fill the fields manually.",
          });
        } finally {
          setLocating(false);
        }
      },
      (geoErr) => {
        setLocating(false);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setLocMsg({
            type: "err",
            text: "Location permission denied. Allow location in browser settings or enter manually.",
          });
        } else if (geoErr.code === geoErr.TIMEOUT) {
          setLocMsg({
            type: "err",
            text: "Location request timed out. Please try again or enter manually.",
          });
        } else {
          setLocMsg({
            type: "err",
            text: "Could not detect current location. Please enter address manually.",
          });
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      }
    );
  };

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

  const stateCode = getStateCode(state);
  const previewOrderRef = `LS${stateCode}${refSuffix}`;

  const upiLink = useMemo(() => {
    return `upi://pay?pa=${encodeURIComponent(STORE_CONFIG.upiId)}&pn=${encodeURIComponent(
      STORE_CONFIG.businessName
    )}&am=${grandTotal.toFixed(2)}&cu=INR&tn=${encodeURIComponent(previewOrderRef)}`;
  }, [grandTotal, previewOrderRef]);

  const qrCodeUrl = useMemo(() => {
    return `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=6&data=${encodeURIComponent(
      upiLink
    )}`;
  }, [upiLink]);

  const copyUpi = () => {
    navigator.clipboard?.writeText(STORE_CONFIG.upiId).catch(() => {});
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  };

  const copyAmount = () => {
    navigator.clipboard?.writeText(String(grandTotal)).catch(() => {});
    setCopiedAmt(true);
    setTimeout(() => setCopiedAmt(false), 2000);
  };

  const hasFireworksItems =
    !FIREWORKS_BOOKING_ENABLED && cart.some((item) => isFireworksProduct(item));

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
      setScreenshotName(file.name);
      setError("");
    } catch {
      setError("Could not read screenshot. Please try another image.");
    } finally {
      e.target.value = "";
    }
  };

  const deliveryReady = Boolean(
    name.trim() &&
      /^\d{10}$/.test(phone.trim()) &&
      deliveryInfo.valid &&
      district.trim() &&
      city.trim() &&
      streetRoad.trim() &&
      address.trim()
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (hasFireworksItems) {
      setError(
        `Fireworks/firecracker items are ${FIREWORKS_UNAVAILABLE_TITLE.toLowerCase()}. Remove them from your cart to submit this order.`
      );
      return;
    }

    const cleanUtr = utr.trim();
    const cleanEmail = customerEmail.trim().toLowerCase();

    if (!name.trim() || !/^\d{10}$/.test(phone.trim())) {
      setError("Enter your full name and a valid 10-digit mobile number.");
      return;
    }
    if (altPhone.trim() && !/^\d{10}$/.test(altPhone.trim())) {
      setError("Alternative mobile number must be 10 digits.");
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Enter a valid email address or leave Email blank.");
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
    if (!acceptedPolicy) {
      setError("Please accept the Terms & Cancellation/RTO Refund Policy to continue.");
      return;
    }

    setLoading(true);
    try {
      const newOrderId = `LS${stateCode}${refSuffix}`;
      const utrLast6 = cleanUtr.slice(-6);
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
          utrLast6,
          amount: grandTotal,
          createdAt: serverTimestamp(),
        });

        tx.set(orderRef, {
          orderId: newOrderId,
          paymentRef: newOrderId,
          stateCode,
          customerUid: customerUid || null,
          customerName: name.trim(),
          customerEmail: cleanEmail || null,
          email: cleanEmail || null,
          phone: phone.trim(),
          altPhone: altPhone.trim() || null,
          pincode: pincode.trim(),
          state,
          district: district.trim(),
          city: city.trim(),
          streetRoad: streetRoad.trim(),
          landmark: landmark.trim() || null,
          address: address.trim(),
          geoLat: geoCoords ? geoCoords.lat : null,
          geoLng: geoCoords ? geoCoords.lng : null,
          acceptedPolicyAt: serverTimestamp(),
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
          utrLast6,
          screenshot,
          status: "PENDING_VERIFICATION",
          verificationStatus: "PENDING_CHECK",
          createdAt: serverTimestamp(),
        });
      });

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("TIMEOUT")), 15000)
      );

      await Promise.race([txPromise, timeoutPromise]);

      setSavedCartSnapshot([...cart]);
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

  const inputCls =
    "box-border w-full min-w-0 max-w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-2.5 text-sm text-[#F8F6FA] placeholder-[#C4B8CC]/45 outline-none transition focus:border-amber-400/70 focus:ring-2 focus:ring-amber-400/15";
  const labelCls =
    "mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#C4B8CC]";

  if (orderId) {
    const isConfirmed =
      liveStatus === "CONFIRMED" ||
      liveStatus === "DISPATCHED" ||
      liveStatus === "IN_TRANSIT" ||
      liveStatus === "COMPLETED";

    return (
      <main className="box-border flex min-h-screen w-full max-w-full items-center justify-center overflow-x-hidden bg-[#101316] px-4 py-12 text-[#F8F6FA]">
        <div className="box-border w-full min-w-0 max-w-md rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-6 text-center shadow-[0_16px_48px_rgba(43,11,61,0.5)] sm:p-8">
          <div
            className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 ${
              isConfirmed
                ? "border-emerald-400/60 bg-emerald-500/15"
                : "border-amber-400/60 bg-amber-500/15"
            }`}
          >
            <CheckCircle2
              className={`h-9 w-9 ${isConfirmed ? "text-emerald-400" : "text-amber-400"}`}
            />
          </div>

          <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.22em] text-[#C4B8CC]">
            {isConfirmed ? "Payment Verified" : "Order Saved • Verifying Payment"}
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-[#F8F6FA]">
            {isConfirmed ? "Order Confirmed!" : "Pre-Booking Received!"}
          </h1>

          <div className="mt-5 space-y-2 rounded-2xl border border-[#472847] bg-[#101316]/80 p-4 text-left text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[#C4B8CC]">Order ID</span>
              <span className="break-all font-mono font-bold tracking-wider text-amber-300">
                {orderId}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[#C4B8CC]">UPI UTR</span>
              <span className="font-mono font-semibold text-[#F8F6FA]">
                ••••••{utr.slice(-6)}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[#C4B8CC]">Amount Paid</span>
              <span className="font-bold text-emerald-400 tabular-nums">
                ₹{grandTotal.toLocaleString("en-IN")}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[#C4B8CC]">Live Status</span>
              <span
                className={`text-right font-bold ${
                  isConfirmed ? "text-emerald-400" : "text-amber-300"
                }`}
              >
                {liveStatus.replace(/_/g, " ")}
              </span>
            </div>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-[#C4B8CC]/90">
            {isConfirmed
              ? "Your payment has been verified! Our team is preparing your order for dispatch."
              : "Do NOT pay again. Your order is safely saved—this screen updates automatically once our team verifies your bank credit."}
          </p>

          <div className="mt-6 space-y-2.5">
            <button
              type="button"
              onClick={() =>
                printOrderInvoice({
                  orderId,
                  customerName: name,
                  phone,
                  addressText: [
                    address,
                    streetRoad,
                    landmark,
                    city,
                    district,
                    state,
                    pincode,
                  ]
                    .filter(Boolean)
                    .join(", "),
                  items: savedCartSnapshot,
                  subtotal,
                  packingCharge,
                  deliveryCharge,
                  discountAmount,
                  couponCode: appliedCoupon?.code || null,
                  totalAmount: grandTotal,
                  utr,
                  status: liveStatus,
                })
              }
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#472847] bg-[#101316] px-6 py-2.5 text-sm font-bold text-[#F8F6FA] transition hover:border-amber-400/50"
            >
              <Printer className="h-4 w-4 text-amber-300" />
              Download / Print Invoice
            </button>

            <Link
              href="/help"
              className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-6 py-2.5 text-sm font-bold text-emerald-300 transition hover:bg-emerald-500/20"
            >
              <MessageCircle className="h-4 w-4" />
              Need Help? Live Support Chat
            </Link>

            <Link
              href="/track-order"
              className="inline-flex w-full items-center justify-center rounded-full border border-[#472847] bg-[#2B0B3D] px-6 py-2.5 text-sm font-bold text-[#F8F6FA] transition hover:bg-[#3B1254]"
            >
              Track Order Live
            </Link>
            <Link
              href="/"
              className="inline-flex w-full items-center justify-center py-2 text-xs font-medium text-[#C4B8CC] hover:text-[#F8F6FA]"
            >
              Back to Lenka Stores
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="box-border min-h-screen w-full max-w-full overflow-x-hidden bg-[#101316] px-4 py-8 pb-24 text-[#F8F6FA] sm:px-8">
      <div className="mx-auto box-border w-full min-w-0 max-w-6xl">
        {/* Top Navigation Bar */}
        <div className="box-border flex w-full min-w-0 max-w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#472847] bg-[#2E1A2E]/90 px-4 py-3 backdrop-blur">
          <div className="flex min-w-0 flex-wrap items-center gap-3 sm:gap-4">
            <LenkaLogo compact />
            <Link
              href="/"
              className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-[#C4B8CC] transition hover:text-[#F8F6FA]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Store
            </Link>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300 sm:inline-flex">
              <Lock className="h-3 w-3" />
              Direct UPI Verified
            </span>
            <Link
              href="/account"
              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#472847] bg-[#101316] px-3.5 py-1.5 text-xs font-semibold text-[#F8F6FA] transition hover:border-amber-400/50"
            >
              <UserCheck className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              <span className="truncate">
                {customerUid ? "Profile Auto-Filled ✓" : "Login to Auto-Fill"}
              </span>
            </Link>
          </div>
        </div>

        {/* Heading + Progress Stepper */}
        <div className="mt-6 flex w-full min-w-0 max-w-full flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300/90">
              Secure Direct Checkout
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#F8F6FA] sm:text-3xl">
              Prepaid UPI Checkout
            </h1>
          </div>

          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 text-[11px] font-semibold sm:gap-2">
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 sm:px-3 ${
                deliveryReady
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-amber-400/50 bg-amber-500/15 text-amber-300"
              }`}
            >
              {deliveryReady ? <Check className="h-3 w-3" /> : "1."} Delivery
            </span>
            <span className="hidden h-px w-4 shrink-0 bg-[#472847] sm:block" />
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 sm:px-3 ${
                /^\d{12}$/.test(utr.trim()) && screenshot
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-[#472847] bg-[#2E1A2E] text-[#C4B8CC]"
              }`}
            >
              2. Pay &amp; Verify
            </span>
            <span className="hidden h-px w-4 shrink-0 bg-[#472847] sm:block" />
            <span className="shrink-0 whitespace-nowrap rounded-full border border-[#472847] bg-[#101316] px-2.5 py-1 text-[#C4B8CC]/70 sm:px-3">
              3. Confirmed
            </span>
          </div>
        </div>

        {!cartReady ? (
          <div className="mt-8 box-border w-full min-w-0 max-w-full rounded-3xl border border-[#472847] bg-[#2E1A2E] p-10">
            <NewtonsCradleLoader label="Loading your cart..." />
          </div>
        ) : cart.length === 0 ? (
          <div className="mx-auto mt-8 box-border w-full min-w-0 max-w-md rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-8 text-center shadow-[0_12px_36px_rgba(0,0,0,0.35)] sm:p-10">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#472847] bg-[#241624]">
              <ShoppingBag className="h-7 w-7 text-[#F5B731]" />
            </div>
            <h2 className="mt-4 text-lg font-extrabold text-[#F8F6FA]">
              Your cart is empty
            </h2>
            <p className="mt-1.5 text-xs text-[#C4B8CC]">
              Add products to your cart before proceeding to prepaid UPI checkout.
            </p>
            <Link
              href="/shop"
              className="mt-5 inline-flex items-center justify-center rounded-full border border-[#F5B731]/50 bg-[#241624] px-6 py-2.5 text-sm font-bold text-[#F8F6FA] transition hover:border-[#F5B731] hover:bg-[#3B1254]"
            >
              Browse Shop
            </Link>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="mt-6 grid w-full min-w-0 max-w-full grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start"
          >
            {/* LEFT COLUMN: Delivery Details + Order Preview + Trust */}
            <div className="w-full min-w-0 max-w-full space-y-6 lg:col-span-7">
              <div className="box-border w-full min-w-0 max-w-full space-y-4 rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-5 shadow-md sm:p-7">
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-[#472847] pb-3.5">
                  <h2 className="min-w-0 text-lg font-bold text-[#F8F6FA]">
                    1. Delivery Details
                  </h2>
                  <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleUseCurrentLocation}
                      disabled={locating}
                      className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-bold text-emerald-300 transition hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {locating ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                      ) : (
                        <LocateFixed className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{locating ? "Detecting..." : "Use Current Location"}</span>
                    </button>
                    <span className="max-w-full shrink-0 rounded-full border border-[#472847] bg-[#101316] px-3 py-1 font-mono text-[11px] font-semibold text-amber-300">
                      Ref: {previewOrderRef}
                    </span>
                  </div>
                </div>

                {locMsg && (
                  <p
                    className={`min-w-0 break-words rounded-xl border px-3 py-2 text-xs font-medium ${
                      locMsg.type === "ok"
                        ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                        : "border-rose-500/35 bg-rose-500/10 text-rose-300"
                    }`}
                  >
                    {locMsg.text}
                  </p>
                )}

                <div className="min-w-0">
                  <label className={labelCls}>Full Name *</label>
                  <input
                    type="text"
                    placeholder="Enter recipient full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={inputCls}
                  />
                </div>

                <div className="grid w-full min-w-0 max-w-full grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label className={labelCls}>10-Digit WhatsApp / Mobile *</label>
                    <input
                      type="tel"
                      maxLength={10}
                      placeholder="e.g. 9876543210"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                      className={inputCls}
                    />
                  </div>
                  <div className="min-w-0">
                    <label className={labelCls}>Alternative Mobile</label>
                    <input
                      type="tel"
                      maxLength={10}
                      placeholder="Optional backup number"
                      value={altPhone}
                      onChange={(e) => setAltPhone(e.target.value.replace(/\D/g, ""))}
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="min-w-0">
                  <label className={labelCls}>
                    Email for Order &amp; Refund Updates (Optional)
                  </label>
                  <input
                    type="email"
                    placeholder="e.g. yourname@gmail.com"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    className={inputCls}
                  />
                </div>

                <div className="grid w-full min-w-0 max-w-full grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label className={labelCls}>6-Digit Pincode *</label>
                    <input
                      type="text"
                      maxLength={6}
                      placeholder="e.g. 500072"
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))}
                      className={`${inputCls} font-mono tracking-wider`}
                    />
                    {pincode.length === 6 && (
                      <p className="mt-1.5 break-words text-[11px] font-semibold text-emerald-300">
                        Zone: {deliveryInfo.zoneLabel} (₹{deliveryInfo.charge})
                      </p>
                    )}
                  </div>
                  <div className="min-w-0">
                    <label className={labelCls}>State *</label>
                    <select
                      value={state}
                      onChange={(e) => setState(e.target.value)}
                      className={inputCls}
                    >
                      {STORE_CONFIG.supportedStates.map((st) => (
                        <option key={st} value={st} className="bg-[#101316] text-[#F8F6FA]">
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid w-full min-w-0 max-w-full grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label className={labelCls}>District *</label>
                    <input
                      type="text"
                      placeholder="Enter district"
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div className="min-w-0">
                    <label className={labelCls}>City / Town *</label>
                    <input
                      type="text"
                      placeholder="Enter city or town"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="grid w-full min-w-0 max-w-full grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label className={labelCls}>Street Name &amp; Road No. *</label>
                    <input
                      type="text"
                      placeholder="e.g. Main Road, Lane 4"
                      value={streetRoad}
                      onChange={(e) => setStreetRoad(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div className="min-w-0">
                    <label className={labelCls}>Nearby Landmark</label>
                    <input
                      type="text"
                      placeholder="e.g. Near Temple / Bus Stop"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="min-w-0">
                  <label className={labelCls}>House / Flat / Door No. &amp; Colony *</label>
                  <textarea
                    rows={2}
                    placeholder="Full door number, apartment name, floor & colony"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>

              {/* Cart Items Preview + Trust Card */}
              <div className="box-border w-full min-w-0 max-w-full overflow-hidden rounded-3xl border-2 border-[#472847] bg-[#2E1A2E]/85 p-5 sm:p-6">
                <p className={labelCls}>
                  Items In Your Order ({cart.reduce((s, item) => s + getItemQty(item), 0)})
                </p>
                <div className="mt-3 w-full min-w-0 space-y-2.5">
                  {cart.map((c, idx) => {
                    const qty = getItemQty(c);
                    const imgKey = `${c.id}::${c.variant || ""}`;
                    const rawImg =
                      (c.variant && productImages[`${c.id}::${c.variant}`]) ||
                      c.image ||
                      productImages[c.id] ||
                      "";
                    const displayImg = rawImg && !brokenImages[imgKey] ? rawImg : "";

                    return (
                      <div
                        key={`${c.id}-${c.variant || idx}`}
                        className="box-border flex w-full min-w-0 max-w-full items-start gap-3 rounded-2xl border border-[#472847] bg-[#101316]/75 p-3 sm:items-center"
                      >
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#472847] bg-[#241624]">
                          {displayImg ? (
                            <img
                              src={displayImg}
                              alt={c.name}
                              onError={() =>
                                setBrokenImages((prev) => ({ ...prev, [imgKey]: true }))
                              }
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="text-xs font-extrabold tracking-wider text-[#F5B731]">
                              LS
                            </span>
                          )}
                        </div>

                        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-[#F8F6FA]">
                              {c.name}
                            </p>
                            <p className="truncate text-[11px] text-[#C4B8CC] tabular-nums">
                              {c.variant ? `${c.variant} • ` : ""}₹
                              {c.price.toLocaleString("en-IN")} each
                            </p>
                          </div>

                          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 sm:shrink-0 sm:flex-nowrap sm:justify-end sm:gap-2.5">
                            <div className="flex shrink-0 items-center gap-1.5">
                              <div className="inline-flex items-center rounded-lg border border-[#472847] bg-[#241624]">
                                <button
                                  type="button"
                                  aria-label={`Decrease quantity of ${c.name}`}
                                  onClick={() => updateQty(c.id, c.variant, -1)}
                                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-l-lg text-[#C4B8CC] transition hover:bg-[#2E1A2E] hover:text-[#F8F6FA]"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="min-w-[1.6rem] text-center text-xs font-bold text-[#F8F6FA] tabular-nums">
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Increase quantity of ${c.name}`}
                                  onClick={() => updateQty(c.id, c.variant, 1)}
                                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-r-lg text-[#C4B8CC] transition hover:bg-[#2E1A2E] hover:text-[#F8F6FA]"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                              <button
                                type="button"
                                aria-label={`Remove ${c.name}`}
                                title="Remove item"
                                onClick={() => updateQty(c.id, c.variant, -qty)}
                                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#472847] bg-[#241624] text-[#C4B8CC]/80 transition hover:border-rose-500/50 hover:bg-rose-500/15 hover:text-rose-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <p className="min-w-0 text-right text-sm font-bold text-[#F8F6FA] tabular-nums sm:min-w-[4.5rem]">
                              ₹{(c.price * qty).toLocaleString("en-IN")}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Trust Strip */}
                <div className="mt-5 grid w-full min-w-0 max-w-full grid-cols-3 gap-2 border-t border-[#472847] pt-4 text-center text-[11px] text-[#C4B8CC]">
                  <div className="min-w-0 break-words rounded-xl bg-[#101316]/60 p-2 sm:p-2.5">
                    <ShieldCheck className="mx-auto mb-1 h-4 w-4 text-emerald-400" />
                    <span className="font-semibold text-[#F8F6FA]">0% Extra Fee</span>
                  </div>
                  <div className="min-w-0 break-words rounded-xl bg-[#101316]/60 p-2 sm:p-2.5">
                    <Lock className="mx-auto mb-1 h-4 w-4 text-amber-300" />
                    <span className="font-semibold text-[#F8F6FA]">UTR Protected</span>
                  </div>
                  <div className="min-w-0 break-words rounded-xl bg-[#101316]/60 p-2 sm:p-2.5">
                    <HelpCircle className="mx-auto mb-1 h-4 w-4 text-[#C4B8CC]" />
                    <span className="font-semibold text-[#F8F6FA]">48h Support</span>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Sticky Summary, Coupon, Dynamic QR & Verification */}
            <div className="box-border w-full min-w-0 max-w-full space-y-5 overflow-hidden rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-5 shadow-[0_12px_40px_rgba(0,0,0,0.35)] sm:p-6 lg:sticky lg:top-6 lg:col-span-5">
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-[#472847] pb-3.5">
                <h2 className="min-w-0 text-lg font-bold text-[#F8F6FA]">
                  2. Summary, Coupon &amp; Pay
                </h2>
                <span className="shrink-0 rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  Prepaid
                </span>
              </div>

              {/* Price Breakdown */}
              <div className="w-full min-w-0 space-y-2 border-b border-[#472847] pb-4 text-xs">
                <div className="flex min-w-0 justify-between gap-2 text-[#C4B8CC]">
                  <span className="min-w-0">Products Subtotal</span>
                  <span className="shrink-0 font-medium text-[#F8F6FA] tabular-nums">
                    ₹{subtotal.toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex min-w-0 justify-between gap-2 text-[#C4B8CC]">
                  <span className="min-w-0">Packing Charges</span>
                  <span className="shrink-0 font-medium text-[#F8F6FA] tabular-nums">
                    ₹{packingCharge.toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex min-w-0 justify-between gap-2 text-[#C4B8CC]">
                  <span className="min-w-0">Delivery Charges</span>
                  <span className="shrink-0 font-medium text-[#F8F6FA] tabular-nums">
                    {deliveryInfo.valid
                      ? `₹${deliveryCharge.toLocaleString("en-IN")}`
                      : "Enter pincode"}
                  </span>
                </div>
                {appliedCoupon && (
                  <div className="flex min-w-0 justify-between gap-2 font-semibold text-[#10B981]">
                    <span className="min-w-0 truncate">
                      Coupon ({appliedCoupon.code})
                      {appliedCoupon.offerNote ? ` • ${appliedCoupon.offerNote}` : ""}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      -₹{discountAmount.toLocaleString("en-IN")}
                    </span>
                  </div>
                )}
                <div className="mt-2 box-border flex w-full min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F5B731]/25 bg-[#101316] px-4 py-3 text-base font-extrabold text-[#F8F6FA]">
                  <span className="min-w-0">Grand Total</span>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-[#F5B731] tabular-nums">
                      ₹{grandTotal.toLocaleString("en-IN")}
                    </span>
                    <button
                      type="button"
                      onClick={copyAmount}
                      className="shrink-0 rounded-lg border border-[#472847] bg-[#2E1A2E] px-2 py-1 text-[10px] font-semibold text-[#C4B8CC] hover:text-[#F8F6FA]"
                    >
                      {copiedAmt ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
              </div>

              {/* Coupon Box */}
              <div className="w-full min-w-0 space-y-1.5">
                <div className="flex w-full min-w-0 gap-2">
                  <div className="relative min-w-0 flex-1">
                    <Tag className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#C4B8CC]" />
                    <input
                      type="text"
                      placeholder="Coupon Code"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      className="box-border w-full min-w-0 max-w-full rounded-xl border border-[#472847] bg-[#101316] py-2.5 pl-9 pr-3 font-mono text-xs uppercase text-[#F8F6FA] placeholder-[#C4B8CC]/55 outline-none focus:border-amber-400/70"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    className="shrink-0 cursor-pointer rounded-xl border border-[#472847] bg-[#2B0B3D] px-4 text-xs font-bold text-[#F8F6FA] transition hover:border-amber-400/40 hover:bg-[#3B1254]"
                  >
                    Apply
                  </button>
                </div>
                {couponMsg && (
                  <p
                    className={`min-w-0 break-words text-[11px] font-medium ${
                      appliedCoupon ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {couponMsg}
                  </p>
                )}
              </div>

              {/* Step 1: Dynamic Scannable QR + UPI App Link */}
              <div className="box-border w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-[#472847] bg-[#101316] p-4 text-xs">
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 font-semibold text-[#F8F6FA]">
                    Step 1: Scan QR or Pay via UPI
                  </p>
                  <span className="shrink-0 font-mono text-[10px] text-[#F5B731]">
                    {previewOrderRef}
                  </span>
                </div>

                <div className="mt-3 w-full min-w-0 space-y-3">
                  <div className="flex w-full min-w-0 flex-col items-center gap-3 sm:flex-row sm:items-center">
                    <div className="shrink-0 overflow-hidden rounded-2xl border-2 border-white bg-white p-1.5 shadow-md">
                      <img
                        src={qrCodeUrl}
                        alt={`UPI QR for ₹${grandTotal}`}
                        className="h-28 w-28 object-contain"
                      />
                    </div>
                    <div className="w-full min-w-0 flex-1 space-y-2 text-center sm:text-left">
                      <p className="break-words text-[11px] leading-snug text-[#C4B8CC]">
                        Scan with any UPI app or tap below to pay{" "}
                        <span className="font-bold text-[#F5B731] tabular-nums">
                          ₹{grandTotal.toLocaleString("en-IN")}
                        </span>
                      </p>
                      <div className="flex w-full min-w-0 flex-wrap justify-center gap-1.5 sm:justify-start">
                        {["GPay", "PhonePe", "Paytm", "BHIM"].map((app) => (
                          <span
                            key={app}
                            className="shrink-0 rounded-md border border-[#472847] bg-[#2E1A2E] px-2.5 py-1 text-[10px] font-bold text-[#F8F6FA]"
                          >
                            {app}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="box-border flex w-full min-w-0 max-w-full items-center justify-between gap-2 rounded-xl border border-[#472847] bg-[#241624] px-3 py-2">
                    <span
                      title={STORE_CONFIG.upiId}
                      className="min-w-0 flex-1 truncate font-mono text-xs font-bold text-[#F8F6FA]"
                    >
                      {STORE_CONFIG.upiId}
                    </span>
                    <button
                      type="button"
                      onClick={copyUpi}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#472847] bg-[#101316] px-2.5 py-1 text-[10px] font-semibold text-[#F8F6FA] transition hover:border-[#F5B731]/60"
                    >
                      <Copy className="h-3 w-3 shrink-0" />
                      {copiedUpi ? "Copied" : "Copy"}
                    </button>
                  </div>

                  <a
                    href={upiLink}
                    className="box-border flex w-full min-w-0 max-w-full items-center justify-center gap-2 rounded-xl border border-[#F5B731]/40 bg-[#2E1A2E] px-3 py-2.5 text-center text-xs font-bold text-[#F8F6FA] transition hover:border-[#F5B731]/70 hover:bg-[#3B1254] tabular-nums"
                  >
                    <Smartphone className="h-4 w-4 shrink-0 text-[#F5B731]" />
                    <span className="min-w-0 truncate">
                      Open UPI App (₹{grandTotal.toLocaleString("en-IN")})
                    </span>
                  </a>
                </div>

                <p className="mt-3 min-w-0 break-words rounded-xl border border-[#F5B731]/20 bg-[#F5B731]/5 px-3 py-2 text-[11px] text-amber-200/90">
                  Paid once? <strong>Do not pay again.</strong> Enter your 12-digit UTR and upload the screenshot below.
                </p>
              </div>

              {/* Step 2: UTR */}
              <div className="w-full min-w-0 max-w-full">
                <label className={labelCls}>
                  Step 2: 12-Digit UTR / UPI Reference Number
                </label>
                <input
                  type="text"
                  maxLength={12}
                  placeholder="e.g. 432198765432"
                  value={utr}
                  onChange={(e) => setUtr(e.target.value.replace(/\D/g, ""))}
                  className={`${inputCls} font-mono tracking-[0.18em]`}
                />
                {utr.length > 0 && utr.length < 12 && (
                  <p className="mt-1 text-[11px] text-amber-300">
                    {12 - utr.length} more digits required
                  </p>
                )}
                {utr.length === 12 && (
                  <p className="mt-1 break-words text-[11px] font-semibold text-emerald-400">
                    12 digits entered ✓ (Ref ending ••••••{utr.slice(-6)})
                  </p>
                )}
              </div>

              {/* Step 3: Screenshot Upload + Preview */}
              <div className="w-full min-w-0 max-w-full">
                <label className={labelCls}>
                  Step 3: Upload Payment Screenshot
                </label>
                <input
                  ref={screenshotInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                {!screenshot ? (
                  <button
                    type="button"
                    onClick={() => screenshotInputRef.current?.click()}
                    className="box-border flex w-full min-w-0 max-w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#472847] bg-[#101316] px-4 py-3 text-xs font-medium text-[#F8F6FA] transition hover:border-[#F5B731]/60"
                  >
                    <Upload className="h-4 w-4 shrink-0 text-[#F5B731]" />
                    <span className="truncate">Choose Payment Screenshot</span>
                  </button>
                ) : (
                  <div className="box-border flex w-full min-w-0 max-w-full items-center justify-between gap-3 overflow-hidden rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 p-2.5">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <img
                        src={screenshot}
                        alt="Uploaded payment proof"
                        className="h-12 w-12 shrink-0 rounded-lg border border-[#472847] object-cover"
                      />
                      <div className="min-w-0 flex-1 text-[11px]">
                        <div className="flex items-center gap-1.5 font-bold text-[#10B981]">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">Screenshot attached</span>
                        </div>
                        <p
                          title={screenshotName || "payment-screenshot.jpg"}
                          className="truncate text-[#F8F6FA]/90"
                        >
                          {screenshotName || "payment-screenshot.jpg"}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => screenshotInputRef.current?.click()}
                      className="shrink-0 cursor-pointer rounded-lg border border-[#472847] bg-[#101316] px-2.5 py-1 text-[11px] font-semibold text-[#F5B731] underline-offset-2 transition hover:border-[#F5B731]/60 hover:underline"
                    >
                      Change
                    </button>
                  </div>
                )}
              </div>

              {/* Policy Consent Checkbox */}
              <label className="box-border flex w-full min-w-0 max-w-full cursor-pointer items-start gap-2.5 rounded-xl border border-[#472847] bg-[#101316]/80 p-3 text-[11px] leading-relaxed text-[#C4B8CC]">
                <input
                  type="checkbox"
                  checked={acceptedPolicy}
                  onChange={(e) => setAcceptedPolicy(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-amber-400"
                />
                <span className="min-w-0 flex-1 break-words">
                  I agree to the{" "}
                  <Link
                    href="/terms"
                    target="_blank"
                    className="font-semibold text-amber-300 underline"
                  >
                    Terms &amp; Cancellation/RTO Policy
                  </Link>{" "}
                  (100% pre-dispatch • 80% post-dispatch • 60% doorstep/RTO).
                </span>
              </label>

              {error && (
                <p className="min-w-0 break-words rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300">
                  {error}
                </p>
              )}

              {/* Compact Final Price Breakdown right above Pay & Submit */}
              <div className="box-border w-full min-w-0 max-w-full space-y-1.5 rounded-2xl border border-[#472847] bg-[#241624] p-3.5 text-xs">
                <div className="flex min-w-0 items-center justify-between gap-2 text-[#C4B8CC]">
                  <span className="min-w-0">Subtotal</span>
                  <span className="shrink-0 font-medium text-[#F8F6FA] tabular-nums">
                    ₹{subtotal.toLocaleString("en-IN")}
                  </span>
                </div>
                {packingCharge > 0 && (
                  <div className="flex min-w-0 items-center justify-between gap-2 text-[#C4B8CC]">
                    <span className="min-w-0">Packing</span>
                    <span className="shrink-0 font-medium text-[#F8F6FA] tabular-nums">
                      ₹{packingCharge.toLocaleString("en-IN")}
                    </span>
                  </div>
                )}
                {appliedCoupon && (
                  <div className="flex min-w-0 items-center justify-between gap-2 font-semibold text-[#10B981]">
                    <span className="min-w-0 truncate">
                      Coupon Discount ({appliedCoupon.code})
                    </span>
                    <span className="shrink-0 tabular-nums">
                      -₹{discountAmount.toLocaleString("en-IN")}
                    </span>
                  </div>
                )}
                <div className="flex min-w-0 items-center justify-between gap-2 text-[#C4B8CC]">
                  <span className="min-w-0">Delivery Charge</span>
                  <span className="shrink-0 font-medium text-[#F8F6FA] tabular-nums">
                    {deliveryInfo.valid
                      ? `₹${deliveryCharge.toLocaleString("en-IN")}`
                      : "Enter pincode"}
                  </span>
                </div>
                <div className="flex min-w-0 items-center justify-between gap-2 border-t border-[#472847] pt-2 text-sm font-extrabold text-[#F8F6FA]">
                  <span className="min-w-0">Grand Total</span>
                  <span className="shrink-0 text-[#F5B731] tabular-nums">
                    ₹{grandTotal.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>

              {hasFireworksItems && (
                <div className="box-border rounded-xl border border-amber-400/50 bg-amber-500/10 px-3 py-2.5 text-xs font-medium text-amber-200">
                  <strong>{FIREWORKS_UNAVAILABLE_TITLE}:</strong> One or more
                  fireworks/firecracker items are in your cart. Remove them to
                  complete checkout.
                </div>
              )}

              <PayNowButton
                type="submit"
                disabled={loading || hasFireworksItems}
                label={
                  hasFireworksItems
                    ? "Remove Unavailable Items"
                    : loading
                      ? "Saving Order..."
                      : `Pay & Submit (₹${grandTotal.toLocaleString("en-IN")})`
                }
                className="box-border w-full min-w-0 max-w-full text-sm shadow-lg"
              />

              {/* Direct Live Help Chat */}
              <div className="flex min-w-0 flex-wrap items-center justify-center gap-2 pt-1 text-[11px] text-[#C4B8CC]">
                <span>Payment issue?</span>
                <Link
                  href="/help"
                  className="inline-flex shrink-0 items-center gap-1 font-bold text-emerald-300 hover:underline"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Chat with Support
                </Link>
              </div>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
