import { NextRequest, NextResponse } from "next/server";
import admin from "firebase-admin";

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
      throw new Error("Firebase Admin env vars missing");
    }
  }
  return admin.firestore();
}

export async function POST(req: NextRequest) {
  try {
    const expectedSecret = process.env.MAIL_WEBHOOK_SECRET;
    const providedSecret = req.headers.get("x-mail-secret");

    if (!expectedSecret || providedSecret !== expectedSecret) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const threadId = String(body?.threadId || "").trim();
    const messageId = String(body?.messageId || "").trim();
    const fromEmail = String(body?.fromEmail || "").trim().toLowerCase();
    const fromName = String(body?.fromName || "").trim();
    const subject = String(body?.subject || "(No subject)").trim();
    const messageBody = String(body?.body || "").trim();
    const orderId = body?.orderId ? String(body.orderId).toUpperCase() : null;
    const receivedAt = String(body?.receivedAt || new Date().toISOString());

    if (!threadId || !fromEmail || !messageBody) {
      return NextResponse.json(
        { ok: false, error: "Missing required reply fields" },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    const safeThreadDocId = threadId.replace(/\//g, "_");
    const threadRef = db.collection("mail_threads").doc(safeThreadDocId);

    // Prevent duplicate message insertion
    if (messageId) {
      const existing = await threadRef
        .collection("messages")
        .where("gmailMessageId", "==", messageId)
        .limit(1)
        .get();
      if (!existing.empty) {
        return NextResponse.json({ ok: true, duplicate: true });
      }
    }

    await threadRef.set(
      {
        threadId,
        orderId,
        customerEmail: fromEmail,
        customerName: fromName || fromEmail.split("@")[0],
        subject,
        lastMessage: messageBody.slice(0, 500),
        lastSender: "CUSTOMER",
        lastAt: receivedAt,
        unread: true,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    await threadRef.collection("messages").add({
      direction: "INBOUND",
      sender: fromEmail,
      senderName: fromName,
      to: "lenkaventures26@gmail.com",
      subject,
      body: messageBody,
      gmailMessageId: messageId || null,
      createdAt: receivedAt,
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
    });

    return NextResponse.json({ ok: true, threadId: safeThreadDocId });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Unknown error" },
      { status: 500 }
    );
  }
}
