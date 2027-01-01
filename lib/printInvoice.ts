export interface InvoiceItem {
  name: string;
  variant?: string | null;
  quantity?: number;
  qty?: number;
  price: number;
}

export interface InvoiceOrder {
  orderId: string;
  invoiceNo?: string;
  invoiceDate?: string;
  customerName: string;
  phone: string;
  addressText: string;
  items: InvoiceItem[];
  subtotal?: number;
  packingCharge?: number;
  deliveryCharge?: number;
  discountAmount?: number;
  couponCode?: string | null;
  totalAmount: number;
  utr?: string;
  status?: string;
}

function buildInvoiceNumber(orderId: string): string {
  const year = new Date().getFullYear();
  const digits = String(orderId || "").replace(/\D/g, "");
  const suffix =
    digits.length >= 6
      ? digits.slice(-6)
      : String(orderId || "000001")
          .replace(/[^A-Za-z0-9]/g, "")
          .toUpperCase()
          .slice(-6)
          .padStart(6, "0");
  return `LS-${year}-${suffix}`;
}

export function printOrderInvoice(order: InvoiceOrder) {
  const invoiceNo = order.invoiceNo || buildInvoiceNumber(order.orderId);
  const invoiceDate =
    order.invoiceDate ||
    new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

  const rows = (order.items || [])
    .map((it, idx) => {
      const q = Number(it.quantity ?? it.qty ?? 1);
      const lineTotal = Number(it.price || 0) * q;
      return `
        <tr>
          <td style="text-align:center;color:#555;">${idx + 1}</td>
          <td>${it.name}${it.variant ? ` (${it.variant})` : ""}</td>
          <td style="text-align:center;">${q}</td>
          <td style="text-align:right;">₹${Number(it.price || 0).toLocaleString("en-IN")}</td>
          <td style="text-align:right;">₹${lineTotal.toLocaleString("en-IN")}</td>
        </tr>`;
    })
    .join("");

  const win = window.open("", "_blank", "width=820,height=780");
  if (!win) return;

  win.document.write(`
    <html>
      <head>
        <title>Invoice ${invoiceNo} - ${order.orderId}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 28px; color: #071410; font-size: 13px; }
          .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #C9A45C; padding-bottom: 12px; gap: 16px; }
          .brand { font-size: 22px; font-weight: bold; letter-spacing: -0.5px; }
          .sub { font-size: 11px; color: #555; margin-top: 2px; }
          .meta { text-align: right; line-height: 1.5; }
          .box { margin-top: 16px; background: #FAF8F3; padding: 12px 14px; border-radius: 8px; border: 1px solid #E5E0D5; line-height: 1.55; }
          table { width: 100%; border-collapse: collapse; margin-top: 18px; }
          th, td { border-bottom: 1px solid #ddd; padding: 9px 6px; text-align: left; }
          th { background: #071410; color: #FFFDF2; font-size: 12px; }
          .totals { margin-top: 16px; width: 290px; margin-left: auto; font-size: 13px; }
          .totals div { display: flex; justify-content: space-between; padding: 4px 0; }
          .grand { font-size: 16px; font-weight: bold; border-top: 2px solid #071410; padding-top: 8px !important; margin-top: 6px; }
          .policy { margin-top: 26px; padding: 10px 12px; background: #F8F9FA; border: 1px solid #E5E7EB; border-radius: 6px; font-size: 10.5px; color: #4B5563; line-height: 1.5; }
          .foot { margin-top: 20px; font-size: 11px; color: #666; text-align: center; }
        </style>
      </head>
      <body>
        <div class="top">
          <div>
            <div class="brand">LENKA STORES</div>
            <div class="sub">Lenka Ventures • Hyderabad &amp; Visakhapatnam, India</div>
            <div class="sub">Support: lenka-stores-diwali-ka-dhamaka.vercel.app/help • lenkaventures26@gmail.com</div>
          </div>
          <div class="meta">
            <strong>TAX / ORDER INVOICE</strong><br/>
            <span style="font-family:monospace;font-weight:bold;">${invoiceNo}</span><br/>
            <span class="sub">Order ID: ${order.orderId}</span><br/>
            <span class="sub">Date: ${invoiceDate}</span><br/>
            <span class="sub">Status: ${order.status || "PENDING_VERIFICATION"}</span>
          </div>
        </div>

        <div class="box">
          <strong>Billed &amp; Shipped To:</strong><br/>
          ${order.customerName} • +91 ${order.phone}<br/>
          ${order.addressText || "-"}<br/>
          ${order.utr ? `<strong>UPI UTR:</strong> <span style="font-family:monospace;">${order.utr}</span>` : ""}
        </div>

        <table>
          <thead>
            <tr>
              <th style="text-align:center;width:44px;">#</th>
              <th>Item</th>
              <th style="text-align:center;width:60px;">Qty</th>
              <th style="text-align:right;width:100px;">Price</th>
              <th style="text-align:right;width:110px;">Total</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>

        <div class="totals">
          ${order.subtotal !== undefined ? `<div><span>Subtotal</span><span>₹${Number(order.subtotal).toLocaleString("en-IN")}</span></div>` : ""}
          ${order.packingCharge ? `<div><span>Packing</span><span>₹${Number(order.packingCharge).toLocaleString("en-IN")}</span></div>` : ""}
          ${order.deliveryCharge ? `<div><span>Delivery</span><span>₹${Number(order.deliveryCharge).toLocaleString("en-IN")}</span></div>` : ""}
          ${order.discountAmount ? `<div style="color:#0a7;"><span>Discount ${order.couponCode ? `(${order.couponCode})` : ""}</span><span>-₹${Number(order.discountAmount).toLocaleString("en-IN")}</span></div>` : ""}
          <div class="grand"><span>Grand Total</span><span>₹${Number(order.totalAmount).toLocaleString("en-IN")}</span></div>
        </div>

        <div class="policy">
          <strong>Cancellation &amp; Refund Policy:</strong>
          Within 48 hrs of order confirmation (before dispatch): 100% refund •
          After dispatch: 80% refund •
          Doorstep cancellation / unanswered calls (RTO): 60% refund.
          Approved refunds are credited to the original UPI/bank account within 3–5 business days of appeal approval confirmation.
        </div>

        <div class="foot">Thank you for shopping with LENKA STORES!</div>
        <script>window.onload = () => { window.print(); }</script>
      </body>
    </html>
  `);
  win.document.close();
}
