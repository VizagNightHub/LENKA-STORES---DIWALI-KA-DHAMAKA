import { NextRequest, NextResponse } from "next/server";
import admin from "firebase-admin";

export type NotifyEventType =
  | "CONFIRMED"
  | "READY_TO_DISPATCH"
  | "IN_TRANSIT"
  | "DELIVERED"
  | "APPEAL_UNDER_PROCESS"
  | "REFUND_PENDING"
  | "REFUNDED"
  | "CUSTOM_REPLY";

interface NotifyBody {
  event: NotifyEventType;
  to: string;
  customerName?: string;
  orderId?: string;
  amount?: number;
  refundAmount?: number;
  refundUtr?: string;
  trackingId?: string;
  expectedDeliveryDate?: string;
  itemsSummary?: string;
  customSubject?: string;
  customMessage?: string;
  threadId?: string;
}

const SITE_URL = "https://lenka-stores-diwali-ka-dhamaka.vercel.app";

function getAdminDb() {
  if (!admin.apps.length) {
    const rawJson =
      process.env.FIREBASE_SERVICE_ACCOUNT_KEY ||
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

    if (rawJson) {
      admin.initializeApp({
        credential: admin.credential.cert(JSON.parse(rawJson)),
      });
    } else if (
      process.env.FIREBASE_PROJECT_ID &&
      process.env.FIREBASE_CLIENT_EMAIL &&
      process.env.FIREBASE_PRIVATE_KEY
    ) {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: process.env.FIREBASE_PROJECT_ID,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
        }),
      });
    } else {
      return null;
    }
  }
  return admin.firestore();
}

function escapeHtml(text: string): string {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function wrapEmailLayout(title: string, badge: string, contentHtml: string) {
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;background:#f5f2f7;padding:24px 12px;color:#1c1624;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e7dff0;">
      <div style="background:#2B0B3D;padding:20px 24px;color:#ffffff;">
        <div style="font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:#FF8C1A;font-weight:700;">${escapeHtml(
          badge
        )}</div>
        <h1 style="margin:6px 0 0;font-size:20px;font-weight:700;color:#ffffff;">LENKA STORES</h1>
      </div>
      <div style="padding:24px;">
        <h2 style="margin:0 0 12px;font-size:18px;color:#2B0B3D;">${escapeHtml(
          title
        )}</h2>
        ${contentHtml}
        <div style="margin-top:24px;padding-top:16px;border-top:1px solid #eee7f5;font-size:12px;color:#665c72;line-height:1.6;">
          Need help? Simply reply to this email or visit our support desk:
          <a href="${SITE_URL}/help" style="color:#472847;font-weight:600;">${SITE_URL}/help</a><br/>
          Track your order live:
          <a href="${SITE_URL}/track-order" style="color:#472847;font-weight:600;">${SITE_URL}/track-order</a><br/>
          <span style="color:#8e839a;">LENKA STORES — Operated by Lenka Ventures</span>
        </div>
      </div>
    </div>
  </div>`;
}

function buildEmail(body: NotifyBody): {
  subject: string;
  textBody: string;
  htmlBody: string;
} {
  const name = body.customerName?.trim() || "Valued Customer";
  const orderId = body.orderId?.trim() || "N/A";
  const amt =
    typeof body.amount === "number"
      ? `₹${body.amount.toLocaleString("en-IN")}`
      : "";
  const refAmt =
    typeof body.refundAmount === "number"
      ? `₹${body.refundAmount.toLocaleString("en-IN")}`
      : amt;

  switch (body.event) {
    case "CONFIRMED":
      return {
        subject: `Order Confirmed — ${orderId} | LENKA STORES`,
        textBody: `Hi ${name}, your order ${orderId} ${amt ? `(${amt})` : ""} is confirmed! ${
          body.itemsSummary ? `Items: ${body.itemsSummary}. ` : ""
        }Track live: ${SITE_URL}/track-order`,
        htmlBody: wrapEmailLayout(
          `Order Confirmed (${orderId})`,
          "ORDER UPDATE",
          `<p style="margin:0 0 12px;line-height:1.6;">Hi <strong>${escapeHtml(
            name
          )}</strong>,</p>
          <p style="margin:0 0 12px;line-height:1.6;">Thank you for shopping with LENKA STORES! Your order <strong>${escapeHtml(
            orderId
          )}</strong> has been confirmed.</p>
          ${
            amt
              ? `<p style="margin:0 0 8px;"><strong>Total Paid:</strong> ${escapeHtml(
                  amt
                )}</p>`
              : ""
          }
          ${
            body.itemsSummary
              ? `<p style="margin:0 0 16px;"><strong>Items:</strong> ${escapeHtml(
                  body.itemsSummary
                )}</p>`
              : ""
          }
          <a href="${SITE_URL}/track-order" style="display:inline-block;background:#472847;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:600;font-size:14px;">Track Order Live</a>`
        ),
      };

    case "READY_TO_DISPATCH":
      return {
        subject: `Packed & Ready to Dispatch — ${orderId} | LENKA STORES`,
        textBody: `Hi ${name}, your order ${orderId} is packed and ready to dispatch from our warehouse. Courier pickup will happen shortly. Track live: ${SITE_URL}/track-order`,
        htmlBody: wrapEmailLayout(
          `Packed & Ready to Dispatch`,
          "WAREHOUSE UPDATE",
          `<p style="margin:0 0 12px;line-height:1.6;">Hi <strong>${escapeHtml(
            name
          )}</strong>,</p>
          <p style="margin:0 0 12px;line-height:1.6;">Good news! Your order <strong>${escapeHtml(
            orderId
          )}</strong> is packed safely and ready for courier handover.</p>
          <p style="margin:0;line-height:1.6;color:#52495d;">Once picked up, you will receive your tracking details automatically.</p>`
        ),
      };

    case "IN_TRANSIT":
      return {
        subject: `On the Way! Delivery Reminder — ${orderId} | LENKA STORES`,
        textBody: `Hi ${name}, your order ${orderId} is on the way!${
          body.trackingId ? ` Tracking ID: ${body.trackingId}.` : ""
        }${
          body.expectedDeliveryDate
            ? ` Expected Delivery: ${body.expectedDeliveryDate}.`
            : ""
        } Friendly reminder: Please attend delivery calls to avoid RTO (60% refund policy applies for doorstep/unanswered-call RTO).`,
        htmlBody: wrapEmailLayout(
          `Your Order Is On the Way`,
          "DELIVERY REMINDER",
          `<p style="margin:0 0 12px;line-height:1.6;">Hi <strong>${escapeHtml(
            name
          )}</strong>,</p>
          <p style="margin:0 0 12px;line-height:1.6;">Your order <strong>${escapeHtml(
            orderId
          )}</strong> is in transit and heading to your doorstep.</p>
          ${
            body.trackingId
              ? `<p style="margin:0 0 6px;"><strong>Tracking ID:</strong> ${escapeHtml(
                  body.trackingId
                )}</p>`
              : ""
          }
          ${
            body.expectedDeliveryDate
              ? `<p style="margin:0 0 12px;"><strong>Expected Delivery:</strong> ${escapeHtml(
                  body.expectedDeliveryDate
                )}</p>`
              : ""
          }
          <div style="background:#fff6eb;border:1px solid #ffd5a6;padding:12px;border-radius:10px;font-size:13px;line-height:1.5;color:#7a4100;">
            <strong>Quick Reminder:</strong> Please keep your phone reachable and attend the courier delivery call. Doorstep cancellations or unanswered-call RTO returns are subject to a 60% refund (40% two-way freight & handling deduction).
          </div>`
        ),
      };

    case "DELIVERED":
      return {
        subject: `Delivered — ${orderId} | LENKA STORES`,
        textBody: `Hi ${name}, your order ${orderId} has been delivered! Thank you for choosing LENKA STORES. Need assistance? ${SITE_URL}/help`,
        htmlBody: wrapEmailLayout(
          `Order Delivered!`,
          "DELIVERED",
          `<p style="margin:0 0 12px;line-height:1.6;">Hi <strong>${escapeHtml(
            name
          )}</strong>,</p>
          <p style="margin:0 0 12px;line-height:1.6;">Your order <strong>${escapeHtml(
            orderId
          )}</strong> has been delivered. We hope you love your purchase!</p>
          <p style="margin:0;line-height:1.6;">If anything needs attention, simply reply to this email or contact us at <a href="${SITE_URL}/help">${SITE_URL}/help</a>.</p>`
        ),
      };

    case "APPEAL_UNDER_PROCESS":
      return {
        subject: `RTO Appeal Under Review — ${orderId} | LENKA STORES`,
        textBody: `Hi ${name}, we received your RTO/refund appeal for order ${orderId}. It is currently under review by our team. We will email you again as soon as it is approved.`,
        htmlBody: wrapEmailLayout(
          `RTO Appeal Under Review`,
          "REFUND / APPEAL UPDATE",
          `<p style="margin:0 0 12px;line-height:1.6;">Hi <strong>${escapeHtml(
            name
          )}</strong>,</p>
          <p style="margin:0 0 12px;line-height:1.6;">We have received your appeal request for order <strong>${escapeHtml(
            orderId
          )}</strong> and our team is currently reviewing the details.</p>
          <p style="margin:0;line-height:1.6;color:#52495d;">Once approved, we will send you a confirmation email with your exact refund amount and credit timeline (3–5 business days).</p>`
        ),
      };

    case "REFUND_PENDING":
      return {
        subject: `Appeal Approved — Refund in 3–5 Business Days (${orderId})`,
        textBody: `Hi ${name}, your refund appeal for order ${orderId} is approved! Eligible amount ${refAmt} will be credited to your original UPI/bank account within 3–5 business days.`,
        htmlBody: wrapEmailLayout(
          `Refund Appeal Approved`,
          "REFUND APPROVED",
          `<p style="margin:0 0 12px;line-height:1.6;">Hi <strong>${escapeHtml(
            name
          )}</strong>,</p>
          <p style="margin:0 0 12px;line-height:1.6;">Your refund request for order <strong>${escapeHtml(
            orderId
          )}</strong> has been <strong>approved</strong>.</p>
          ${
            refAmt
              ? `<p style="margin:0 0 8px;"><strong>Approved Refund Amount:</strong> ${escapeHtml(
                  refAmt
                )}</p>`
              : ""
          }
          <p style="margin:0;line-height:1.6;">The amount will be credited to your original UPI / bank account within <strong>3–5 business days</strong>. We will send another email with the Refund UTR as soon as the transfer is completed.</p>`
        ),
      };

    case "REFUNDED":
      return {
        subject: `Refund Processed — ${orderId} | LENKA STORES`,
        textBody: `Hi ${name}, your refund ${refAmt} for order ${orderId} has been transferred to your original UPI/bank account.${
          body.refundUtr ? ` Refund UTR: ${body.refundUtr}.` : ""
        } Thank you for your patience.`,
        htmlBody: wrapEmailLayout(
          `Refund Processed Successfully`,
          "REFUND COMPLETED",
          `<p style="margin:0 0 12px;line-height:1.6;">Hi <strong>${escapeHtml(
            name
          )}</strong>,</p>
          <p style="margin:0 0 12px;line-height:1.6;">Your refund for order <strong>${escapeHtml(
            orderId
          )}</strong> has been transferred to your original UPI / bank account.</p>
          ${
            refAmt
              ? `<p style="margin:0 0 6px;"><strong>Refund Amount:</strong> ${escapeHtml(
                  refAmt
                )}</p>`
              : ""
          }
          ${
            body.refundUtr
              ? `<p style="margin:0 0 12px;"><strong>Refund UTR / Reference:</strong> ${escapeHtml(
                  body.refundUtr
                )}</p>`
              : ""
          }
          <p style="margin:0;line-height:1.6;color:#52495d;">Depending on your bank, it may take a few hours to reflect in your statement.</p>`
        ),
      };

    case "CUSTOM_REPLY":
    default: {
      const msg = (body.customMessage || "").trim();
      const subj =
        (body.customSubject || "").trim() ||
        `Update regarding your order ${orderId} | LENKA STORES`;
      return {
        subject: subj,
        textBody: msg,
        htmlBody: wrapEmailLayout(
          orderId !== "N/A" ? `Order Update — ${orderId}` : "Message from LENKA STORES",
          "CUSTOMER SUPPORT",
          `<p style="margin:0 0 12px;line-height:1.6;">Hi <strong>${escapeHtml(
            name
          )}</strong>,</p>
          <div style="margin:0;line-height:1.7;white-space:pre-wrap;">${escapeHtml(
            msg
          )}</div>`
        ),
      };
    }
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as NotifyBody;
    const to = String(body?.to || "").trim();
    if (!to || !to.includes("@")) {
      return NextResponse.json(
        { ok: false, skipped: true, reason: "Missing or invalid customer email" },
        { status: 200 }
      );
    }

    const scriptUrl = process.env.MAIL_SCRIPT_URL;
    const mailSecret = process.env.MAIL_WEBHOOK_SECRET;

    if (!scriptUrl || !mailSecret) {
      return NextResponse.json(
        {
          ok: false,
          skipped: true,
          reason:
            "Missing MAIL_SCRIPT_URL or MAIL_WEBHOOK_SECRET in Vercel Environment Variables",
        },
        { status: 200 }
      );
    }

    const emailContent = buildEmail(body);

    const gasRes = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: mailSecret,
        to,
        subject: emailContent.subject,
        textBody: emailContent.textBody,
        htmlBody: emailContent.htmlBody,
        threadId: body.threadId || "",
      }),
    });

    const gasJson = await gasRes.json().catch(() => ({ ok: false }));
    if (!gasRes.ok || !gasJson?.ok) {
      return NextResponse.json(
        { ok: false, error: gasJson?.error || "Apps Script send failed" },
        { status: 502 }
      );
    }

    // Log sent message into Firestore mail_threads for the Admin Mail Center
    const db = getAdminDb();
    if (db) {
      const threadDocId = String(
        gasJson.threadId || body.threadId || `${body.orderId || "mail"}_${Date.now()}`
      ).replace(/\//g, "_");
      const nowIso = new Date().toISOString();
      const threadRef = db.collection("mail_threads").doc(threadDocId);

      await threadRef.set(
        {
          threadId: gasJson.threadId || body.threadId || threadDocId,
          orderId: body.orderId || null,
          customerEmail: to.toLowerCase(),
          customerName: body.customerName || "",
          subject: emailContent.subject,
          lastEvent: body.event,
          lastMessage: emailContent.textBody.slice(0, 500),
          lastSender: "ADMIN",
          lastAt: nowIso,
          unread: false,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      await threadRef.collection("messages").add({
        direction: "OUTBOUND",
        event: body.event,
        sender: "lenkaventures26@gmail.com",
        to: to.toLowerCase(),
        subject: emailContent.subject,
        body: emailContent.textBody,
        gmailMessageId: gasJson.messageId || null,
        createdAt: nowIso,
        timestamp: admin.firestore.FieldValue.serverTimestamp(),
      });
    }

    return NextResponse.json({
      ok: true,
      threadId: gasJson.threadId || null,
      messageId: gasJson.messageId || null,
      subject: emailContent.subject,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Unknown error" },
      { status: 500 }
    );
  }
}
