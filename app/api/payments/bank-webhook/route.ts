import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/firebase";

interface WebhookPayload {
  utr?: string;
  amount?: number | string;
  orderRef?: string;
  note?: string;
  bankName?: string;
  receivedAt?: string;
  rawSnippet?: string;
}

function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 3) return 99;
  const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
    Array(b.length + 1).fill(0)
  );
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[a.length][b.length];
}

export async function POST(req: NextRequest) {
  try {
    const expectedSecret = process.env.BANK_WEBHOOK_SECRET || "";
    const providedSecret = req.headers.get("x-webhook-secret") || "";

    if (!expectedSecret || providedSecret !== expectedSecret) {
      return NextResponse.json(
        { ok: false, error: "Unauthorized webhook request." },
        { status: 401 }
      );
    }

    const body = (await req.json()) as WebhookPayload;
    const cleanUtr = String(body.utr || "").replace(/\D/g, "");
    const amount = Number(body.amount || 0);
    const noteText = String(body.orderRef || body.note || "").toUpperCase();
    const bankName = String(body.bankName || "Axis Bank");

    if (!/^\d{12}$/.test(cleanUtr) || !(amount > 0)) {
      return NextResponse.json(
        { ok: false, error: "Valid 12-digit UTR and positive amount required." },
        { status: 400 }
      );
    }

    // Load prefix setting (default LS = Lenka Stores)
    let prefix = "LS";
    let autoConfirmEnabled = false;
    try {
      const cfgSnap = await getDoc(doc(db, "settings", "bank_verify"));
      if (cfgSnap.exists()) {
        const cfg = cfgSnap.data();
        if (cfg.orderPrefix) prefix = String(cfg.orderPrefix).toUpperCase();
        autoConfirmEnabled = Boolean(cfg.autoConfirmEnabled);
      }
    } catch {
      // Keep safe defaults
    }

    // Check if UTR was already saved in bank_credits
    const creditRef = doc(db, "bank_credits", cleanUtr);
    const existingCredit = await getDoc(creditRef);
    if (existingCredit.exists()) {
      return NextResponse.json({
        ok: true,
        duplicate: true,
        message: "Credit already recorded.",
      });
    }

    // Extract LSXXXXXX reference if present
    const refRegex = new RegExp(`${prefix}[A-Z]{2}\\d{6}`);
    const refMatch = noteText.match(refRegex);
    const extractedOrderRef = refMatch ? refMatch[0] : null;

    // Look for pending orders to match
    const pendingSnap = await getDocs(
      query(
        collection(db, "orders"),
        where("status", "==", "PENDING_VERIFICATION")
      )
    );

    let matchedOrderId: string | null = null;
    let matchStatus: "AUTO_VERIFIED" | "TYPO_CHECK" | "AMOUNT_MISMATCH" | "UNMATCHED" =
      "UNMATCHED";
    let matchScore = 0;

    for (const d of pendingSnap.docs) {
      const o = d.data() as {
        orderId?: string;
        utr?: string;
        totalAmount?: number;
      };
      const oUtr = String(o.utr || "").replace(/\D/g, "");
      const oTotal = Number(o.totalAmount || 0);
      const oId = String(o.orderId || d.id).toUpperCase();

      // 1. Exact UTR match
      if (oUtr && oUtr === cleanUtr) {
        matchedOrderId = d.id;
        if (amount >= oTotal) {
          matchStatus = autoConfirmEnabled ? "AUTO_VERIFIED" : "TYPO_CHECK";
          matchScore = 100;
        } else {
          matchStatus = "AMOUNT_MISMATCH";
          matchScore = 60;
        }
        break;
      }

      // 2. Order Serial match + amount
      if (extractedOrderRef && oId === extractedOrderRef && amount >= oTotal) {
        matchedOrderId = d.id;
        matchStatus = "TYPO_CHECK";
        matchScore = 92;
        break;
      }

      // 3. 1-2 digit UTR typo check + exact amount
      if (
        oUtr.length === 12 &&
        amount === oTotal &&
        editDistance(oUtr, cleanUtr) <= 2
      ) {
        matchedOrderId = d.id;
        matchStatus = "TYPO_CHECK";
        matchScore = 90;
        break;
      }
    }

    await setDoc(creditRef, {
      utr: cleanUtr,
      utrLast6: cleanUtr.slice(-6),
      amount,
      bankName,
      orderRef: extractedOrderRef,
      matchedOrderId,
      matchStatus,
      matchScore,
      rawSnippet: String(body.rawSnippet || "").slice(0, 220),
      receivedAt: body.receivedAt || new Date().toISOString(),
      createdAt: serverTimestamp(),
    });

    if (matchedOrderId) {
      const orderUpdate: Record<string, unknown> = {
        verificationStatus: matchStatus,
        bankMatchedUtr: cleanUtr,
        bankMatchedAmount: amount,
        bankMatchScore: matchScore,
      };
      if (matchStatus === "AUTO_VERIFIED") {
        orderUpdate.status = "CONFIRMED";
        orderUpdate.verifiedBy = "AUTO_BANK_WEBHOOK";
      }
      await updateDoc(doc(db, "orders", matchedOrderId), orderUpdate);
    }

    return NextResponse.json({
      ok: true,
      utr: cleanUtr,
      matchedOrderId,
      matchStatus,
      matchScore,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Webhook processing error." },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "Lenka Ventures Bank Credit Webhook",
    configured: Boolean(process.env.BANK_WEBHOOK_SECRET),
  });
}
