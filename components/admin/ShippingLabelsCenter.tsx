"use client";

import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  Lock,
  Printer,
  Save,
  SlidersHorizontal,
  Truck,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { db } from "@/lib/firebase";
import { OrderRecord } from "@/components/admin/OrdersManager";

type LabelSizeKey =
  | "4x6"
  | "4x4"
  | "3x2"
  | "80mm"
  | "58mm"
  | "a4_4"
  | "a4_2"
  | "custom";

type LabelFilter = "READY_TODAY" | "ALL_READY" | "UNPRINTED" | "PRINTED" | "ALL";

interface ExtendedOrder extends OrderRecord {
  courierPartner?: string;
  labelPrintedAt?: unknown;
  labelPrintCount?: number;
  createdAt?: unknown;
  stateCode?: string;
  utrLast6?: string;
  subtotal?: number;
  packingCharge?: number;
  deliveryCharge?: number;
  discountAmount?: number;
}

const COURIER_PRESETS = [
  "Delhivery",
  "DTDC",
  "BlueDart",
  "Professional Couriers",
  "India Post",
  "Private Transport",
];

const LABEL_SIZES: {
  key: LabelSizeKey;
  label: string;
  desc: string;
  widthMm: number;
  heightMm: number;
  pageCss: string;
}[] = [
  {
    key: "4x6",
    label: '4" × 6" (100×150 mm)',
    desc: "Flipkart / Amazon standard thermal",
    widthMm: 100,
    heightMm: 150,
    pageCss: "100mm 150mm",
  },
  {
    key: "4x4",
    label: '4" × 4" (100×100 mm)',
    desc: "Square thermal sticker",
    widthMm: 100,
    heightMm: 100,
    pageCss: "100mm 100mm",
  },
  {
    key: "3x2",
    label: '3" × 2" (76×51 mm)',
    desc: "Small Bluetooth sticker printer",
    widthMm: 76,
    heightMm: 51,
    pageCss: "76mm 51mm",
  },
  {
    key: "80mm",
    label: "80mm Thermal Roll",
    desc: "POS / portable 80mm roll",
    widthMm: 76,
    heightMm: 120,
    pageCss: "80mm auto",
  },
  {
    key: "58mm",
    label: "58mm Mini Roll",
    desc: "Mini pocket Bluetooth printer",
    widthMm: 54,
    heightMm: 100,
    pageCss: "58mm auto",
  },
  {
    key: "a4_4",
    label: "A4 (4 Labels / Sheet)",
    desc: "Normal home / office printer",
    widthMm: 95,
    heightMm: 132,
    pageCss: "A4 portrait",
  },
  {
    key: "a4_2",
    label: "A4 (2 Labels / Sheet)",
    desc: "Large packing sticker + items",
    widthMm: 190,
    heightMm: 132,
    pageCss: "A4 portrait",
  },
  {
    key: "custom",
    label: "Custom Size (mm)",
    desc: "Set your own printer width × height",
    widthMm: 100,
    heightMm: 150,
    pageCss: "100mm 150mm",
  },
];

// Standard Code-39 vector barcode table (9 elements: bar/space alternating)
const CODE39_MAP: Record<string, string> = {
  "0": "nnnwwnwnn",
  "1": "wnnwnnnnw",
  "2": "nnwwnnnnw",
  "3": "wnwwnnnnn",
  "4": "nnnwwnnnw",
  "5": "wnnwwnnnn",
  "6": "nnwwwnnnn",
  "7": "nnnwnnwnw",
  "8": "wnnwnnwnn",
  "9": "nnwwnnwnn",
  A: "wnnnnwnnw",
  B: "nnwnnwnnw",
  C: "wnwnnwnnn",
  D: "nnnnwwnnw",
  E: "wnnnwwnnn",
  F: "nnwnwwnnn",
  G: "nnnnnwwnw",
  H: "wnnnnwwnn",
  I: "nnwnnwwnn",
  J: "nnnnwwwnn",
  K: "wnnnnnnww",
  L: "nnwnnnnww",
  M: "wnwnnnnwn",
  N: "nnnnwnnww",
  O: "wnnnwnnwn",
  P: "nnwnwnnwn",
  Q: "nnnnnnwww",
  R: "wnnnnnwwn",
  S: "nnwnnnwwn",
  T: "nnnnwnwwn",
  U: "wwnnnnnnw",
  V: "nwwnnnnnw",
  W: "wwwnnnnnn",
  X: "nwnnwnnnw",
  Y: "wwnnwnnnn",
  Z: "nwwnwnnnn",
  "-": "nwnnnnwnw",
  ".": "wwnnnnwnn",
  " ": "nwwnnnwnn",
  "*": "nwnnwnwnn",
};

function buildCode39Svg(rawValue: string, heightPx = 38): string {
  const clean = rawValue
    .toUpperCase()
    .replace(/[^0-9A-Z\-. ]/g, "")
    .trim();
  if (!clean) return "";
  const encoded = `*${clean}*`;
  const narrow = 2;
  const wide = 5;
  let x = 10; // Quiet zone left
  const rects: string[] = [];

  for (let i = 0; i < encoded.length; i++) {
    const pattern = CODE39_MAP[encoded[i]];
    if (!pattern) continue;
    for (let j = 0; j < pattern.length; j++) {
      const w = pattern[j] === "w" ? wide : narrow;
      if (j % 2 === 0) {
        rects.push(`<rect x="${x}" y="0" width="${w}" height="${heightPx}" fill="#000"/>`);
      }
      x += w;
    }
    x += narrow; // Inter-character gap
  }
  const totalWidth = x + 10; // Quiet zone right
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${heightPx}" width="100%" height="${heightPx}" preserveAspectRatio="xMidYMid meet" style="display:block;max-width:100%;">${rects.join(
    ""
  )}</svg>`;
}

function escapeHtml(val: string | number | undefined | null): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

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

function isReadyStatus(status?: string): boolean {
  return (
    status === "CONFIRMED" ||
    status === "PACKED" ||
    status === "DISPATCHED" ||
    status === "IN_TRANSIT"
  );
}

export function ShippingLabelsCenter({ orders }: { orders: OrderRecord[] }) {
  const extOrders = orders as ExtendedOrder[];

  const [sizeKey, setSizeKey] = useState<LabelSizeKey>("4x6");
  const [customW, setCustomW] = useState<number>(100);
  const [customH, setCustomH] = useState<number>(150);
  const [hidePrice, setHidePrice] = useState(false);
  const [filter, setFilter] = useState<LabelFilter>("ALL_READY");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [courierDrafts, setCourierDrafts] = useState<Record<string, string>>({});
  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string>("");

  useEffect(() => {
    try {
      const savedSize = window.localStorage.getItem("lenka_label_size") as LabelSizeKey | null;
      if (savedSize && LABEL_SIZES.some((s) => s.key === savedSize)) {
        setSizeKey(savedSize);
      }
      const savedW = Number(window.localStorage.getItem("lenka_label_custom_w"));
      const savedH = Number(window.localStorage.getItem("lenka_label_custom_h"));
      if (savedW >= 30 && savedW <= 250) setCustomW(savedW);
      if (savedH >= 30 && savedH <= 320) setCustomH(savedH);
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    setCourierDrafts((prev) => {
      const next = { ...prev };
      extOrders.forEach((o) => {
        if (next[o.id] === undefined) next[o.id] = o.courierPartner || "";
      });
      return next;
    });
    setTrackingDrafts((prev) => {
      const next = { ...prev };
      extOrders.forEach((o) => {
        if (next[o.id] === undefined) next[o.id] = o.trackingId || "";
      });
      return next;
    });
  }, [extOrders]);

  const handleSizeChange = (next: LabelSizeKey) => {
    setSizeKey(next);
    try {
      window.localStorage.setItem("lenka_label_size", next);
    } catch {
      // Ignore storage errors
    }
  };

  const handleCustomDimSave = (w: number, h: number) => {
    setCustomW(w);
    setCustomH(h);
    try {
      window.localStorage.setItem("lenka_label_custom_w", String(w));
      window.localStorage.setItem("lenka_label_custom_h", String(h));
    } catch {
      // Ignore storage errors
    }
  };

  const todayStart = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }, []);

  const filteredOrders = useMemo(() => {
    return extOrders.filter((o) => {
      const ready = isReadyStatus(o.status);
      const printed = Number(o.labelPrintCount || 0) > 0;
      const isToday = toMs(o.createdAt) >= todayStart;

      if (filter === "READY_TODAY") return ready && isToday;
      if (filter === "ALL_READY") return ready;
      if (filter === "UNPRINTED") return ready && !printed;
      if (filter === "PRINTED") return printed;
      return true;
    });
  }, [extOrders, filter, todayStart]);

  const activeSize = useMemo(() => {
    const found = LABEL_SIZES.find((s) => s.key === sizeKey) || LABEL_SIZES[0];
    if (sizeKey === "custom") {
      return {
        ...found,
        widthMm: customW,
        heightMm: customH,
        pageCss: `${customW}mm ${customH}mm`,
      };
    }
    return found;
  }, [sizeKey, customW, customH]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectAllVisibleReady = () => {
    const ids = filteredOrders
      .filter((o) => isReadyStatus(o.status))
      .map((o) => o.id);
    setSelectedIds(ids);
  };

  const saveCourierDetails = async (order: ExtendedOrder) => {
    setSavingId(order.id);
    setFeedbackMsg("");
    try {
      await updateDoc(doc(db, "orders", order.id), {
        courierPartner: (courierDrafts[order.id] || "").trim() || null,
        trackingId: (trackingDrafts[order.id] || "").trim() || null,
      });
      setFeedbackMsg(`Saved delivery partner for ${order.orderId || order.id}`);
    } catch {
      setFeedbackMsg("Failed to save delivery partner. Try again.");
    } finally {
      setSavingId(null);
    }
  };

  const markPrintedInFirestore = async (list: ExtendedOrder[]) => {
    await Promise.all(
      list.map((o) =>
        updateDoc(doc(db, "orders", o.id), {
          labelPrintedAt: serverTimestamp(),
          labelPrintCount: Number(o.labelPrintCount || 0) + 1,
        }).catch(() => undefined)
      )
    );
  };

  const openPrintLabelsWindow = async (
    targetOrders: ExtendedOrder[],
    isTestLabel = false
  ) => {
    if (targetOrders.length === 0) return;

    const w = activeSize.widthMm;
    const h = activeSize.heightMm;
    const isSmall = w <= 78;
    const isA4Grid = sizeKey === "a4_4" || sizeKey === "a4_2";

    const cardsHtml = targetOrders
      .map((o) => {
        const oid = o.orderId || o.id;
        const courier = courierDrafts[o.id] || o.courierPartner || "Standard Dispatch";
        const awb = trackingDrafts[o.id] || o.trackingId || "";
        const fullAddr = [
          o.houseNo,
          o.address,
          o.streetRoad || o.street,
          o.landmark ? `Near ${o.landmark}` : "",
          o.city,
          o.district,
          o.state,
        ]
          .filter(Boolean)
          .join(", ");
        const totalQty = (o.items || []).reduce(
          (sum, it) => sum + Number(it.quantity ?? it.qty ?? 1),
          0
        );
        const itemsText = (o.items || [])
          .map(
            (it) =>
              `${escapeHtml(it.name)}${
                it.variant ? ` (${escapeHtml(it.variant)})` : ""
              } × ${Number(it.quantity ?? it.qty ?? 1)}`
          )
          .join("<br/>");
        const orderSvg = buildCode39Svg(oid, isSmall ? 28 : 40);
        const awbSvg = awb ? buildCode39Svg(awb, isSmall ? 22 : 30) : "";

        return `
          <div class="label-card ${isSmall ? "small" : ""}">
            <div class="row top-bar">
              <div>
                <div class="brand">LENKA STORES</div>
                <div class="sub">Lenka Ventures • HYD / VIZAG</div>
              </div>
              <div class="prepaid-box">PREPAID<br/><span>₹0 COLLECT</span></div>
            </div>

            <div class="row barcode-block">
              ${orderSvg}
              <div class="oid-text">${escapeHtml(oid)}</div>
            </div>

            <div class="row address-block">
              <div class="ship-tag">SHIP TO:</div>
              <div class="cust-name">${escapeHtml(o.customerName || "Customer")}</div>
              <div class="cust-addr">${escapeHtml(fullAddr || "Address pending")}</div>
              <div class="pin-row">
                <span class="pincode">PIN: ${escapeHtml(o.pincode || "------")}</span>
                <span class="phone">PH: ${escapeHtml(o.phone || "")}${
                  o.altPhone ? ` / ${escapeHtml(o.altPhone)}` : ""
                }</span>
              </div>
            </div>

            <div class="row courier-block">
              <div><strong>PARTNER:</strong> ${escapeHtml(courier)}</div>
              ${awb ? `<div><strong>AWB:</strong> ${escapeHtml(awb)}</div>` : ""}
              ${awbSvg ? `<div style="margin-top:3px;">${awbSvg}</div>` : ""}
            </div>

            <div class="row items-block">
              <div class="items-head">ITEMS (${totalQty})${
                hidePrice
                  ? ""
                  : ` — TOTAL: ₹${Number(o.totalAmount || 0).toLocaleString("en-IN")}`
              }</div>
              <div class="items-list">${itemsText || "—"}</div>
            </div>

            <div class="foot-row">
              <span>FROM: Lenka Stores, Hyderabad, TS</span>
              <span>FRAGILE / HANDLE WITH CARE</span>
            </div>
          </div>
        `;
      })
      .join("");

    const printHtml = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${isTestLabel ? "Test Label" : `Shipping Labels (${targetOrders.length})`}</title>
  <style>
    @page {
      size: ${activeSize.pageCss};
      margin: ${isA4Grid ? "6mm" : "0"};
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: #fff;
      color: #000;
      font-family: Arial, Helvetica, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      display: ${isA4Grid ? "grid" : "block"};
      ${
        sizeKey === "a4_4"
          ? "grid-template-columns: 1fr 1fr; gap: 5mm;"
          : sizeKey === "a4_2"
            ? "grid-template-columns: 1fr; gap: 6mm;"
            : ""
      }
    }
    .label-card {
      width: ${w}mm;
      min-height: ${h - (isA4Grid ? 0 : 1)}mm;
      border: 2px solid #000;
      padding: 3mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background: #fff;
      color: #000;
      page-break-inside: avoid;
      ${isA4Grid ? "" : "page-break-after: always;"}
    }
    .label-card:last-child { page-break-after: auto; }
    .label-card.small { padding: 1.8mm; font-size: 8.5px; }
    .row { border-bottom: 1.5px solid #000; padding: 2mm 0; }
    .label-card.small .row { padding: 1mm 0; }
    .top-bar { display: flex; justify-content: space-between; align-items: center; padding-top: 0; }
    .brand { font-size: ${isSmall ? "11px" : "15px"}; font-weight: 900; letter-spacing: 0.5px; }
    .sub { font-size: ${isSmall ? "7px" : "9px"}; font-weight: 600; }
    .prepaid-box {
      border: 2px solid #000;
      padding: 2px 6px;
      text-align: center;
      font-size: ${isSmall ? "8px" : "10px"};
      font-weight: 900;
      line-height: 1.15;
    }
    .prepaid-box span { font-size: ${isSmall ? "6.5px" : "8px"}; font-weight: 700; }
    .barcode-block { text-align: center; }
    .oid-text { font-family: monospace; font-size: ${isSmall ? "9.5px" : "12px"}; font-weight: 900; letter-spacing: 1px; margin-top: 1px; }
    .ship-tag { font-size: ${isSmall ? "7px" : "9px"}; font-weight: 800; }
    .cust-name { font-size: ${isSmall ? "10px" : "13px"}; font-weight: 900; margin-top: 1px; }
    .cust-addr { font-size: ${isSmall ? "8px" : "10px"}; line-height: 1.25; margin-top: 2px; }
    .pin-row { display: flex; justify-content: space-between; align-items: center; margin-top: 4px; gap: 6px; flex-wrap: wrap; }
    .pincode { font-size: ${isSmall ? "10.5px" : "14px"}; font-weight: 900; border: 1.5px solid #000; padding: 1px 5px; }
    .phone { font-size: ${isSmall ? "8px" : "10px"}; font-weight: 800; }
    .courier-block { font-size: ${isSmall ? "7.5px" : "10px"}; }
    .items-head { font-size: ${isSmall ? "7.5px" : "9.5px"}; font-weight: 900; margin-bottom: 2px; }
    .items-list { font-size: ${isSmall ? "7.5px" : "9.5px"}; line-height: 1.25; }
    .foot-row { display: flex; justify-content: space-between; font-size: ${isSmall ? "6.5px" : "8px"}; font-weight: 700; padding-top: 2mm; }
  </style>
</head>
<body>
  <div class="sheet">${cardsHtml}</div>
  <script>
    window.onload = function () {
      setTimeout(function () { window.print(); }, 250);
    };
  </script>
</body>
</html>`;

    const win = window.open("", "_blank", "width=900,height=700");
    if (!win) {
      setFeedbackMsg("Popup blocked! Please allow popups for this site to print.");
      return;
    }
    win.document.open();
    win.document.write(printHtml);
    win.document.close();

    if (!isTestLabel) {
      await markPrintedInFirestore(targetOrders);
      setFeedbackMsg(`Sent ${targetOrders.length} label(s) to print (${activeSize.label}).`);
    }
  };

  const openManifestPrint = () => {
    const list =
      selectedIds.length > 0
        ? extOrders.filter((o) => selectedIds.includes(o.id))
        : filteredOrders.filter((o) => isReadyStatus(o.status));
    if (list.length === 0) return;

    const rowsHtml = list
      .map(
        (o, i) => `<tr>
          <td>${i + 1}</td>
          <td style="font-family:monospace;font-weight:700;">${escapeHtml(o.orderId || o.id)}</td>
          <td>${escapeHtml(o.customerName)}</td>
          <td>${escapeHtml(o.city || o.district)}, ${escapeHtml(o.pincode)}</td>
          <td>${escapeHtml(courierDrafts[o.id] || o.courierPartner || "—")}</td>
          <td style="font-family:monospace;">${escapeHtml(trackingDrafts[o.id] || o.trackingId || "—")}</td>
          <td>${(o.items || []).reduce((s, it) => s + Number(it.quantity ?? it.qty ?? 1), 0)}</td>
        </tr>`
      )
      .join("");

    const manifestHtml = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Courier Handoff Manifest</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    body { font-family: Arial, sans-serif; color: #000; }
    h1 { margin: 0 0 4px; font-size: 20px; }
    p { margin: 0 0 12px; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #000; padding: 6px; text-align: left; }
    th { background: #f2f2f2; }
    .sign { margin-top: 32px; display: flex; justify-content: space-between; font-size: 12px; font-weight: bold; }
  </style>
</head>
<body>
  <h1>LENKA STORES — Courier Handoff Manifest</h1>
  <p>Date: ${new Date().toLocaleDateString("en-IN")} • Total Orders: ${list.length}</p>
  <table>
    <thead>
      <tr>
        <th>#</th><th>Order ID</th><th>Customer</th><th>City / PIN</th><th>Courier Partner</th><th>AWB / Tracking</th><th>Qty</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sign">
    <div>Packed By Signature: ___________________</div>
    <div>Delivery Pickup Boy Signature: ___________________</div>
  </div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 200); };</script>
</body>
</html>`;

    const win = window.open("", "_blank", "width=900,height=700");
    if (!win) return;
    win.document.open();
    win.document.write(manifestHtml);
    win.document.close();
  };

  const runTestLabel = () => {
    const dummy: ExtendedOrder = {
      id: "TEST",
      orderId: "LSAP123456",
      customerName: "Sample Test Customer",
      phone: "9876543210",
      pincode: "500072",
      state: "Andhra Pradesh",
      district: "Visakhapatnam",
      city: "Vizag",
      address: "Door 1-23, Main Road",
      courierPartner: "Delhivery",
      trackingId: "DLV987654321",
      totalAmount: 1499,
      status: "CONFIRMED",
      items: [{ name: "Test Label Pack", quantity: 1, price: 1499 }],
    };
    openPrintLabelsWindow([dummy], true);
  };

  const readyCount = extOrders.filter((o) => isReadyStatus(o.status)).length;
  const unprintedCount = extOrders.filter(
    (o) => isReadyStatus(o.status) && !Number(o.labelPrintCount || 0)
  ).length;
  const selectedOrders = extOrders.filter(
    (o) => selectedIds.includes(o.id) && isReadyStatus(o.status)
  );

  return (
    <div className="space-y-5">
      {/* Printer Settings & Controls */}
      <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[var(--admin-muted)]" />
              <h3 className="text-sm font-bold text-[var(--admin-text)]">
                USB / Bluetooth Printer &amp; Label Size Setup
              </h3>
            </div>
            <p className="mt-1 text-xs text-[var(--admin-muted)]">
              Prints pure Black &amp; White with vector Code-39 barcode. Your browser remembers your connected thermal or A4 printer.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={sizeKey}
              onChange={(e) => handleSizeChange(e.target.value as LabelSizeKey)}
              className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs font-semibold text-[var(--admin-text)] outline-none focus:border-[var(--admin-accent)]"
            >
              {LABEL_SIZES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label} — {s.desc}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setHidePrice((p) => !p)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs font-semibold text-[var(--admin-text)] hover:opacity-85"
            >
              {hidePrice ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {hidePrice ? "Price Hidden" : "Show Price"}
            </button>

            <button
              type="button"
              onClick={runTestLabel}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs font-semibold text-[var(--admin-text)] hover:opacity-85"
            >
              <Printer className="h-3.5 w-3.5" />
              Test Print
            </button>
          </div>
        </div>

        {sizeKey === "custom" && (
          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[var(--admin-border)] pt-3 text-xs">
            <label className="flex items-center gap-2 text-[var(--admin-muted)]">
              Width (mm):
              <input
                type="number"
                min={30}
                max={250}
                value={customW}
                onChange={(e) => handleCustomDimSave(Number(e.target.value) || 100, customH)}
                className="w-20 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2 py-1 text-[var(--admin-text)]"
              />
            </label>
            <label className="flex items-center gap-2 text-[var(--admin-muted)]">
              Height (mm):
              <input
                type="number"
                min={30}
                max={320}
                value={customH}
                onChange={(e) => handleCustomDimSave(customW, Number(e.target.value) || 150)}
                className="w-20 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2 py-1 text-[var(--admin-text)]"
              />
            </label>
          </div>
        )}
      </div>

      {/* Filter & Bulk Action Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "READY_TODAY", label: "Today Ready" },
              { id: "ALL_READY", label: `All Ready (${readyCount})` },
              { id: "UNPRINTED", label: `Unprinted (${unprintedCount})` },
              { id: "PRINTED", label: "Printed" },
              { id: "ALL", label: "All Orders" },
            ] as { id: LabelFilter; label: string }[]
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                filter === f.id
                  ? "border-[var(--admin-accent)] bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                  : "border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-muted)] hover:text-[var(--admin-text)]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={selectAllVisibleReady}
            className="cursor-pointer rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--admin-text)]"
          >
            Select Ready
          </button>
          <button
            type="button"
            onClick={openManifestPrint}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--admin-text)]"
          >
            <ClipboardList className="h-3.5 w-3.5" />
            Manifest PDF
          </button>
          <button
            type="button"
            disabled={selectedOrders.length === 0}
            onClick={() => openPrintLabelsWindow(selectedOrders)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--admin-accent)] px-3.5 py-1.5 text-xs font-bold text-[var(--admin-accent-text)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Printer className="h-3.5 w-3.5" />
            Bulk Print ({selectedOrders.length})
          </button>
        </div>
      </div>

      {feedbackMsg && (
        <div className="rounded-xl border border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--admin-success-text)]">
          {feedbackMsg}
        </div>
      )}

      {/* Orders Label List */}
      <div className="space-y-3">
        {filteredOrders.length === 0 ? (
          <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-8 text-center text-xs text-[var(--admin-muted)]">
            No orders match this filter. Confirm pending payments first to unlock label printing.
          </div>
        ) : (
          filteredOrders.map((order) => {
            const ready = isReadyStatus(order.status);
            const printCount = Number(order.labelPrintCount || 0);
            const checked = selectedIds.includes(order.id);
            const oid = order.orderId || order.id;

            return (
              <div
                key={order.id}
                className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      disabled={!ready}
                      checked={checked}
                      onChange={() => toggleSelect(order.id)}
                      className="mt-1 h-4 w-4 cursor-pointer accent-[var(--admin-accent)] disabled:cursor-not-allowed disabled:opacity-40"
                    />
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[var(--admin-text)]">
                          {oid}
                        </span>
                        <span className="rounded-full border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2 py-0.5 text-[10px] font-bold text-[var(--admin-text)]">
                          {order.status || "PENDING"}
                        </span>
                        {printCount > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--admin-success-text)]">
                            <CheckCircle2 className="h-3 w-3" />
                            PRINTED ×{printCount}
                          </span>
                        ) : ready ? (
                          <span className="rounded-full border border-[var(--admin-warning-border)] bg-[var(--admin-warning-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--admin-warning-text)]">
                            NOT PRINTED
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--admin-danger-text)]">
                            <Lock className="h-3 w-3" />
                            Verify First
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-[var(--admin-text)]">
                        {order.customerName || "Customer"} • {order.phone} • ₹
                        {Number(order.totalAmount || 0).toLocaleString("en-IN")}
                      </p>
                      <p className="text-[11px] text-[var(--admin-muted)]">
                        {[order.address, order.city, order.district, order.state, order.pincode]
                          .filter(Boolean)
                          .join(", ")}
                      </p>
                    </div>
                  </div>

                  {/* Third-Party Courier Controls + Print Button */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5">
                      <Truck className="h-3.5 w-3.5 text-[var(--admin-muted)]" />
                      <input
                        list="lenka-couriers"
                        placeholder="Delivery Partner"
                        value={courierDrafts[order.id] ?? ""}
                        onChange={(e) =>
                          setCourierDrafts((prev) => ({
                            ...prev,
                            [order.id]: e.target.value,
                          }))
                        }
                        className="w-36 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-1.5 text-xs text-[var(--admin-text)] outline-none focus:border-[var(--admin-accent)]"
                      />
                    </div>
                    <input
                      placeholder="AWB / Tracking ID"
                      value={trackingDrafts[order.id] ?? ""}
                      onChange={(e) =>
                        setTrackingDrafts((prev) => ({
                          ...prev,
                          [order.id]: e.target.value,
                        }))
                      }
                      className="w-36 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-1.5 font-mono text-xs text-[var(--admin-text)] outline-none focus:border-[var(--admin-accent)]"
                    />
                    <button
                      type="button"
                      disabled={savingId === order.id}
                      onClick={() => saveCourierDetails(order)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-1.5 text-xs font-semibold text-[var(--admin-text)] hover:opacity-85"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingId === order.id ? "..." : "Save"}
                    </button>

                    <button
                      type="button"
                      disabled={!ready}
                      onClick={() => openPrintLabelsWindow([order])}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--admin-accent)] px-3 py-1.5 text-xs font-bold text-[var(--admin-accent-text)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      {printCount > 0 ? "Reprint" : "Print Label"}
                    </button>
                  </div>
                </div>

                {!ready && (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-[var(--admin-warning-text)]">
                    <AlertTriangle className="h-3 w-3" />
                    Label print is locked until this order payment is confirmed.
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>

      <datalist id="lenka-couriers">
        {COURIER_PRESETS.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
    </div>
  );
}
