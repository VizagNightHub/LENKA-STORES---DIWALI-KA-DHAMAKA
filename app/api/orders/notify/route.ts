import { NextResponse } from "next/server";

interface NotifyPayload {
  to: string;
  customerName?: string;
  orderId: string;
  event: "CONFIRMED" | "DISPATCHED" | "APPEAL_APPROVED" | "REFUNDED";
  trackingId?: string;
  expectedDeliveryDate?: string;
  refundAmount?: number;
  refundPercent?: number;
  refundUtr?: string;
}

function buildEmail(payload: NotifyPayload): { subject: string; html: string } {
  const name = payload.customerName || "Customer";
  const id = payload.orderId;

  if (payload.event === "CONFIRMED") {
    return {
      subject: `Order Confirmed — ${id} | LENKA STORES`,
      html: `<p>Hi ${name},</p><p>Your payment has been verified and your order <strong>${id}</strong> is now <strong>Confirmed</strong>. We are preparing your parcel for dispatch.</p><p>Track live: <a href="https://lenka-stores-diwali-ka-dhamaka.vercel.app/track-order">Track Order</a></p>`,
    };
  }
  if (payload.event === "DISPATCHED") {
    return {
      subject: `Order Dispatched — ${id} | LENKA STORES`,
      html: `<p>Hi ${name},</p><p>Great news! Your order <strong>${id}</strong> has been dispatched.</p>${
        payload.trackingId
          ? `<p><strong>Tracking ID:</strong> ${payload.trackingId}</p>`
          : ""
      }${
        payload.expectedDeliveryDate
          ? `<p><strong>Expected Delivery:</strong> ${payload.expectedDeliveryDate}</p>`
          : ""
      }<p>Track live: <a href="https://lenka-stores-diwali-ka-dhamaka.vercel.app/track-order">Track Order</a></p>`,
    };
  }
  if (payload.event === "APPEAL_APPROVED") {
    return {
      subject: `Cancellation Appeal Approved — ${id} | LENKA STORES`,
      html: `<p>Hi ${name},</p><p>Your cancellation appeal for order <strong>${id}</strong> has been <strong>approved</strong>.</p><p>Eligible Refund: <strong>₹${Number(
        payload.refundAmount || 0
      ).toLocaleString("en-IN")}</strong> (${payload.refundPercent ?? 100}% per our Cancellation &amp; RTO Policy).</p><p>The amount will be credited to your original UPI/bank account within <strong>3 working days</strong>.</p>`,
    };
  }
  return {
    subject: `Refund Completed — ${id} | LENKA STORES`,
    html: `<p>Hi ${name},</p><p>Your refund of <strong>₹${Number(
      payload.refundAmount || 0
    ).toLocaleString("en-IN")}</strong> for order <strong>${id}</strong> has been sent.</p>${
      payload.refundUtr
        ? `<p><strong>Refund UTR:</strong> ${payload.refundUtr}</p>`
        : ""
    }<p>Thank you for shopping with LENKA STORES.</p>`,
  };
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as NotifyPayload;
    if (!body?.to || !body?.orderId || !body?.event) {
      return NextResponse.json(
        { ok: false, error: "Missing required fields." },
        { status: 400 }
      );
    }

    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      return NextResponse.json({
        ok: false,
        skipped: true,
        message: "RESEND_API_KEY not configured yet.",
      });
    }

    const from =
      process.env.ORDER_NOTIFY_FROM || "LENKA STORES <onboarding@resend.dev>";
    const { subject, html } = buildEmail(body);

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [body.to],
        subject,
        html,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        { ok: false, error: errText },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Notification error." },
      { status: 500 }
    );
  }
}
