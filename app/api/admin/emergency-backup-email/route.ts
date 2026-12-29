import { NextRequest, NextResponse } from "next/server";
import admin from "firebase-admin";

const EMERGENCY_TARGET_EMAIL = "lenkaventures26@gmail.com";
const SITE_URL = "https://lenka-stores-diwali-ka-dhamaka.vercel.app";
const MAX_INLINE_JSON_CHARS = 60_000;

interface BackupSummaryInput {
  totalDocs: number;
  totalProducts: number;
  dropshipProducts: number;
  normalProducts: number;
  totalOrders: number;
  processingOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  rtoOrders: number;
  customers: number;
  usedUtrs: number;
  bankCredits: number;
  paymentsAndUtrs: number;
  ganiChats: number;
  ganiMemory: number;
  ganiAudits: number;
  ganiRecords: number;
  totalOrderValue?: number;
  totalRefundValue?: number;
}

interface EmergencyEmailBody {
  filename?: string;
  createdAt?: string;
  sizeKb?: number;
  includeScreenshots?: boolean;
  collectionCounts?: Record<string, number>;
  collectionErrors?: string[];
  summary?: Partial<BackupSummaryInput>;
  backupJson?: string;
}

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

function formatInr(n: number | undefined): string {
  const num = Number(n ?? 0);
  if (!Number.isFinite(num)) return "₹0";
  return `₹${Math.round(num).toLocaleString("en-IN")}`;
}

function statRowHtml(label: string, value: string | number, accent?: string) {
  return `<tr>
    <td style="padding:7px 10px;border-bottom:1px solid #ede6f4;font-size:13px;color:#4a3f57;">${escapeHtml(label)}</td>
    <td style="padding:7px 10px;border-bottom:1px solid #ede6f4;font-size:13px;font-weight:700;text-align:right;color:${accent || "#1c1624"};">${escapeHtml(String(value))}</td>
  </tr>`;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as EmergencyEmailBody;
    const scriptUrl = process.env.MAIL_SCRIPT_URL;
    const mailSecret = process.env.MAIL_WEBHOOK_SECRET;

    const missingEnv: string[] = [];
    if (!scriptUrl) missingEnv.push("MAIL_SCRIPT_URL");
    if (!mailSecret) missingEnv.push("MAIL_WEBHOOK_SECRET");

    if (missingEnv.length > 0) {
      return NextResponse.json(
        {
          ok: false,
          skipped: true,
          target: EMERGENCY_TARGET_EMAIL,
          missingEnv,
          reason: `Missing ${missingEnv.join(" and ")} in server environment variables. Configure them in Vercel to enable automated emergency email delivery.`,
        },
        { status: 200 }
      );
    }

    const createdAt = body.createdAt || new Date().toISOString();
    const displayTime = new Date(createdAt).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
    });
    const filename =
      body.filename || `lenka-stores-backup-${createdAt.slice(0, 10)}.json`;
    const sizeKb = Number(body.sizeKb ?? 0);
    const s = body.summary || {};
    const counts = body.collectionCounts || {};
    const collectionErrors = Array.isArray(body.collectionErrors)
      ? body.collectionErrors.filter(Boolean)
      : [];

    const hasInlineJson =
      typeof body.backupJson === "string" &&
      body.backupJson.length > 0 &&
      body.backupJson.length <= MAX_INLINE_JSON_CHARS;

    const subject = `EMERGENCY BACKUP SNAPSHOT — ${s.totalDocs ?? 0} Records | ${createdAt.slice(0, 10)} | LENKA STORES`;

    const summaryLines = [
      `LENKA STORES — EMERGENCY BACKUP SNAPSHOT`,
      `Target: ${EMERGENCY_TARGET_EMAIL}`,
      `Captured: ${displayTime} IST`,
      `Snapshot File: ${filename} (~${sizeKb} KB, Screenshots: ${body.includeScreenshots ? "Included" : "Excluded"})`,
      ``,
      `KEY COUNTS`,
      `- Total Records: ${s.totalDocs ?? 0}`,
      `- Total Products: ${s.totalProducts ?? 0} (Normal: ${s.normalProducts ?? 0} | Dropship: ${s.dropshipProducts ?? 0})`,
      `- Total Orders: ${s.totalOrders ?? 0} (Processing: ${s.processingOrders ?? 0} | Completed: ${s.completedOrders ?? 0} | RTO/Appeals: ${s.rtoOrders ?? 0} | Cancelled: ${s.cancelledOrders ?? 0})`,
      `- Customers: ${s.customers ?? 0}`,
      `- Payments & UTRs: ${s.paymentsAndUtrs ?? 0} (used_utrs: ${s.usedUtrs ?? 0} | bank_credits: ${s.bankCredits ?? 0})`,
      `- GANI Records: ${s.ganiRecords ?? 0} (chats: ${s.ganiChats ?? 0} | memory: ${s.ganiMemory ?? 0} | audits: ${s.ganiAudits ?? 0})`,
      `- Total Order Value: ${formatInr(s.totalOrderValue)}`,
      `- Total Refund Value Recorded: ${formatInr(s.totalRefundValue)}`,
      ``,
      `COLLECTIONS SCANNED`,
      ...Object.entries(counts).map(([k, v]) => `- ${k}: ${v}`),
    ];

    if (collectionErrors.length > 0) {
      summaryLines.push(
        ``,
        `COLLECTIONS WITH READ WARNINGS: ${collectionErrors.join(", ")}`
      );
    }

    if (hasInlineJson && body.backupJson) {
      summaryLines.push(
        ``,
        `--- BEGIN LENKA BACKUP JSON (${filename}) ---`,
        body.backupJson,
        `--- END LENKA BACKUP JSON ---`
      );
    } else {
      summaryLines.push(
        ``,
        `NOTE: Full JSON vault (${sizeKb} KB) was kept out of the email body to avoid Gmail/Apps Script size clipping. Use "Download Restore Vault (.JSON)" and "Download All Documents (.XLSX)" in Data Vault & Backup Center and save them to a private Google Drive folder.`,
        `Admin Backup Center: ${SITE_URL}/lenka-ops-d27`
      );
    }

    const collectionRowsHtml = Object.entries(counts)
      .map(([col, cnt]) => statRowHtml(col, cnt))
      .join("");

    const errorsBannerHtml =
      collectionErrors.length > 0
        ? `<div style="margin:14px 0;padding:10px 12px;border-radius:10px;background:#fff7ed;border:1px solid #fdba74;font-size:12px;color:#9a3412;">
            <strong>Read warnings:</strong> ${escapeHtml(collectionErrors.join(", "))}
          </div>`
        : "";

    const inlineJsonNoteHtml = hasInlineJson
      ? `<div style="margin:16px 0 0;padding:12px;border-radius:10px;background:#ecfdf5;border:1px solid #6ee7b7;font-size:12px;color:#065f46;">
          <strong>Compact JSON Included:</strong> Because this snapshot is compact (${sizeKb} KB), the full JSON backup is embedded in the plain-text copy of this email.
        </div>`
      : `<div style="margin:16px 0 0;padding:12px;border-radius:10px;background:#fef3c7;border:1px solid #fcd34d;font-size:12px;color:#92400e;">
          <strong>Vault Download Reminder:</strong> Full JSON snapshot (~${sizeKb} KB) is too large to embed safely inside an email body without clipping. Please click <strong>Download Restore Vault (.JSON)</strong> and <strong>Download All Documents (.XLSX)</strong> in Admin &rarr; Data Backup Center and save them to a private Google Drive folder.
        </div>`;

    const htmlBody = `
    <div style="font-family:Arial,Helvetica,sans-serif;background:#f5f2f7;padding:24px 12px;color:#1c1624;">
      <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e7dff0;">
        <div style="background:#2B0B3D;padding:20px 24px;color:#ffffff;">
          <div style="font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:#FF8C1A;font-weight:700;">EMERGENCY BACKUP VAULT</div>
          <h1 style="margin:6px 0 0;font-size:20px;font-weight:700;color:#ffffff;">LENKA STORES</h1>
          <div style="margin-top:4px;font-size:12px;color:#e7dff0;">Snapshot captured ${escapeHtml(displayTime)} IST</div>
        </div>
        <div style="padding:22px 24px;">
          <h2 style="margin:0 0 8px;font-size:17px;color:#2B0B3D;">Full Admin Backup Summary</h2>
          <p style="margin:0 0 14px;font-size:12px;color:#665c72;">
            File: <strong>${escapeHtml(filename)}</strong> &middot; Size: <strong>~${sizeKb} KB</strong> &middot; Media: <strong>${body.includeScreenshots ? "Included" : "Excluded"}</strong>
          </p>

          <table style="width:100%;border-collapse:collapse;border:1px solid #e7dff0;border-radius:10px;overflow:hidden;margin-bottom:16px;">
            <thead>
              <tr style="background:#2B0B3D;color:#ffffff;">
                <th style="padding:8px 10px;font-size:12px;text-align:left;">Metric</th>
                <th style="padding:8px 10px;font-size:12px;text-align:right;">Count / Value</th>
              </tr>
            </thead>
            <tbody>
              ${statRowHtml("Total Documents Scanned", s.totalDocs ?? 0, "#2B0B3D")}
              ${statRowHtml("Total Products", s.totalProducts ?? 0)}
              ${statRowHtml("Normal Products", s.normalProducts ?? 0)}
              ${statRowHtml("Dropship Products", s.dropshipProducts ?? 0)}
              ${statRowHtml("Total Orders", s.totalOrders ?? 0)}
              ${statRowHtml("Processing Orders", s.processingOrders ?? 0, "#b45309")}
              ${statRowHtml("Completed Orders", s.completedOrders ?? 0, "#15803d")}
              ${statRowHtml("RTO & Appeals", s.rtoOrders ?? 0, "#c2410c")}
              ${statRowHtml("Cancelled Orders", s.cancelledOrders ?? 0)}
              ${statRowHtml("Customers", s.customers ?? 0)}
              ${statRowHtml("Payments & UTRs (used_utrs + bank_credits)", s.paymentsAndUtrs ?? 0)}
              ${statRowHtml("GANI Records (chats + memory + audits)", s.ganiRecords ?? 0)}
              ${statRowHtml("Total Order Value", formatInr(s.totalOrderValue), "#15803d")}
              ${statRowHtml("Total Refund Value Recorded", formatInr(s.totalRefundValue))}
            </tbody>
          </table>

          ${errorsBannerHtml}

          <h3 style="margin:14px 0 6px;font-size:14px;color:#2B0B3D;">Collection Breakdown (${Object.keys(counts).length})</h3>
          <table style="width:100%;border-collapse:collapse;border:1px solid #e7dff0;">
            <thead>
              <tr style="background:#f3edf7;color:#2B0B3D;">
                <th style="padding:6px 10px;font-size:12px;text-align:left;border-bottom:1px solid #d6cedc;">Collection</th>
                <th style="padding:6px 10px;font-size:12px;text-align:right;border-bottom:1px solid #d6cedc;">Docs</th>
              </tr>
            </thead>
            <tbody>
              ${collectionRowsHtml || statRowHtml("No collections reported", 0)}
            </tbody>
          </table>

          ${inlineJsonNoteHtml}

          <div style="margin-top:20px;padding-top:14px;border-top:1px solid #eee7f5;font-size:11px;color:#665c72;line-height:1.5;">
            Open Admin Backup Center: <a href="${SITE_URL}/lenka-ops-d27" style="color:#472847;font-weight:600;">${SITE_URL}/lenka-ops-d27</a><br/>
            LENKA STORES — Automated Emergency Backup Alert
          </div>
        </div>
      </div>
    </div>`;

    const textBody = summaryLines.join("\n");

    const gasRes = await fetch(scriptUrl as string, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: mailSecret,
        to: EMERGENCY_TARGET_EMAIL,
        subject,
        textBody,
        htmlBody,
        threadId: "",
      }),
    });

    const gasJson = await gasRes.json().catch(() => ({ ok: false }));
    if (!gasRes.ok || !gasJson?.ok) {
      return NextResponse.json(
        {
          ok: false,
          target: EMERGENCY_TARGET_EMAIL,
          error: gasJson?.error || "Apps Script email send failed",
        },
        { status: 502 }
      );
    }

    // Log into mail_threads if firebase-admin is configured (same pattern as /api/orders/notify)
    try {
      const db = getAdminDb();
      if (db) {
        const threadDocId = String(
          gasJson.threadId || `backup_${Date.now()}`
        ).replace(/\//g, "_");
        const nowIso = new Date().toISOString();
        const threadRef = db.collection("mail_threads").doc(threadDocId);

        await threadRef.set(
          {
            threadId: gasJson.threadId || threadDocId,
            orderId: null,
            customerEmail: EMERGENCY_TARGET_EMAIL,
            customerName: "Lenka Ventures Admin",
            subject,
            lastEvent: "EMERGENCY_BACKUP",
            lastMessage: `Emergency backup summary sent (${s.totalDocs ?? 0} docs, ~${sizeKb} KB).`,
            lastSender: "ADMIN",
            lastAt: nowIso,
            unread: false,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true }
        );

        await threadRef.collection("messages").add({
          direction: "OUTBOUND",
          event: "EMERGENCY_BACKUP",
          sender: EMERGENCY_TARGET_EMAIL,
          to: EMERGENCY_TARGET_EMAIL,
          subject,
          body: summaryLines.slice(0, 45).join("\n"),
          gmailMessageId: gasJson.messageId || null,
          createdAt: nowIso,
          timestamp: admin.firestore.FieldValue.serverTimestamp(),
        });
      }
    } catch {
      // Do not fail the response if mail_threads logging fails
    }

    return NextResponse.json({
      ok: true,
      target: EMERGENCY_TARGET_EMAIL,
      subject,
      inlineJsonIncluded: hasInlineJson,
      threadId: gasJson.threadId || null,
      messageId: gasJson.messageId || null,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        target: EMERGENCY_TARGET_EMAIL,
        error: err instanceof Error ? err.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
