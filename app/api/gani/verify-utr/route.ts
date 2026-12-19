import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 30;

const MODELS = ["gemini-3.5-flash-lite", "gemini-4-hydrogen"];

interface VerifyResult {
  extractedUtr: string;
  extractedAmount: number | null;
  paymentApp: string;
  paidAtText: string;
  status: "MATCH" | "AMOUNT_MISMATCH" | "UTR_MISMATCH" | "DUPLICATE_UTR" | "UNREADABLE";
  note: string;
}

function normalizeUtr(raw: string): string {
  return String(raw || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Missing GEMINI_API_KEY in Vercel environment variables." },
        { status: 500 }
      );
    }

    const body = await req.json();
    const screenshotUrl = String(body?.screenshotUrl || "").trim();
    const expectedAmount = Number(body?.expectedAmount ?? 0) || 0;
    const submittedUtr = normalizeUtr(body?.submittedUtr || "");
    const existingUtrs: string[] = Array.isArray(body?.existingUtrs)
      ? body.existingUtrs.map((u: unknown) => normalizeUtr(String(u || "")))
      : [];

    if (!screenshotUrl) {
      return NextResponse.json(
        { error: "screenshotUrl is required." },
        { status: 400 }
      );
    }

    // Fetch screenshot bytes safely
    const imgRes = await fetch(screenshotUrl);
    if (!imgRes.ok) {
      return NextResponse.json(
        { error: "Unable to download payment screenshot." },
        { status: 400 }
      );
    }
    const contentType = imgRes.headers.get("content-type") || "image/jpeg";
    const buffer = await imgRes.arrayBuffer();
    const base64Data = Buffer.from(buffer).toString("base64");

    const prompt = `Extract payment details from this Indian UPI payment screenshot (PhonePe, GPay, Paytm, BHIM, or Bank transfer).
Respond ONLY with valid JSON (no markdown fences):
{
  "utr": "12-digit UTR / Ref No / UPI Transaction ID or empty string",
  "amount": number or null,
  "paymentApp": "PhonePe | Google Pay | Paytm | BHIM | Bank | Unknown",
  "paidAtText": "date & time text visible on screenshot or empty string"
}`;

    let rawJson = "";
    for (const model of MODELS) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  { text: prompt },
                  {
                    inline_data: {
                      mime_type: contentType.startsWith("image/")
                        ? contentType
                        : "image/jpeg",
                      data: base64Data,
                    },
                  },
                ],
              },
            ],
            generationConfig: { maxOutputTokens: 250 },
          }),
        }
      );

      if (res.ok) {
        const data = await res.json();
        rawJson =
          data?.candidates?.[0]?.content?.parts
            ?.map((p: { text?: string }) => p?.text || "")
            .join("")
            .trim() || "";
        if (rawJson) break;
      }
    }

    if (!rawJson) {
      const unreadable: VerifyResult = {
        extractedUtr: "",
        extractedAmount: null,
        paymentApp: "Unknown",
        paidAtText: "",
        status: "UNREADABLE",
        note: "Screenshot clear ga read kaledhu — manual ga check cheyandi.",
      };
      return NextResponse.json(unreadable);
    }

    const cleaned = rawJson.replace(/```json|```/gi, "").trim();
    const parsed = JSON.parse(cleaned) as {
      utr?: string;
      amount?: number | string | null;
      paymentApp?: string;
      paidAtText?: string;
    };

    const extractedUtr = normalizeUtr(parsed?.utr || "");
    const amtNum =
      parsed?.amount !== null && parsed?.amount !== undefined && parsed?.amount !== ""
        ? Number(String(parsed.amount).replace(/[^0-9.]/g, ""))
        : null;
    const extractedAmount =
      amtNum !== null && !Number.isNaN(amtNum) ? amtNum : null;

    let status: VerifyResult["status"] = "MATCH";
    let note = "UTR & Amount verified cleanly.";

    if (!extractedUtr) {
      status = "UNREADABLE";
      note = "UTR number screenshot lo clear ga dorakaledhu.";
    } else if (existingUtrs.includes(extractedUtr)) {
      status = "DUPLICATE_UTR";
      note = `Duplicate Alert! UTR ${extractedUtr} already earlier order lo use ayyindhi.`;
    } else if (submittedUtr && submittedUtr !== extractedUtr) {
      status = "UTR_MISMATCH";
      note = `Submitted UTR (${submittedUtr}) != Screenshot UTR (${extractedUtr}).`;
    } else if (
      expectedAmount > 0 &&
      extractedAmount !== null &&
      Math.abs(extractedAmount - expectedAmount) > 1
    ) {
      status = "AMOUNT_MISMATCH";
      note = `Expected ₹${expectedAmount}, Screenshot shows ₹${extractedAmount}.`;
    }

    const result: VerifyResult = {
      extractedUtr,
      extractedAmount,
      paymentApp: String(parsed?.paymentApp || "Unknown"),
      paidAtText: String(parsed?.paidAtText || ""),
      status,
      note,
    };

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error: "UTR verification failed.",
        details: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
