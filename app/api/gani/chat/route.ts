import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 30;

const MODELS = ["gemini-3.5-flash-lite", "gemini-4-hydrogen"];

function buildSystemInstruction(storeSnapshot: Record<string, unknown>) {
  const istNow = new Date().toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "full",
    timeStyle: "short",
  });
  return `You are GANI, the AI Executive Officer & Operations Manager for LENKA STORES (Lenka Ventures), serving Founder Lenka Vardhan Sai ("Boss") exclusively.
Current IST time: ${istNow}.
Live store snapshot: ${JSON.stringify(storeSnapshot || {})}.
Language: Reply naturally in crisp, friendly Telugu-mixed English (matching Boss's tone) — short, sharp, executive replies (2–4 sentences unless asked for detail).
Knowledge: Answer BOTH Lenka Stores questions AND general world/internet questions up to today using live Google Search grounding when helpful.
Navigation: If Boss asks to open a page, append exactly one tag at the end: [NAVIGATE:orders], [NAVIGATE:products], [NAVIGATE:ads], [NAVIGATE:coupons], [NAVIGATE:customers], or [NAVIGATE:feedback].
Safety rule: Never auto-execute destructive actions (deleting products, price changes, marking payments confirmed, refunds, publishing live ads) without explicit Boss approval.`;
}

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { reply: "Boss, Vercel lo GEMINI_API_KEY set cheyyaledhu." },
        { status: 500 }
      );
    }

    const body = await req.json();
    const message = String(body?.message || "").trim();
    const history = Array.isArray(body?.history) ? body.history : [];
    const storeSnapshot =
      body?.storeSnapshot && typeof body.storeSnapshot === "object"
        ? body.storeSnapshot
        : {};

    if (!message) {
      return NextResponse.json(
        { reply: "Boss, em adagalanukunnaro cheppandi!" },
        { status: 400 }
      );
    }

    // Build clean alternating turns ending with user
    const contents: Array<{ role: string; parts: Array<{ text: string }> }> = [];
    for (const h of history.slice(-8)) {
      const text = String(h?.content || "").trim();
      if (!text) continue;
      contents.push({
        role: h?.role === "assistant" ? "model" : "user",
        parts: [{ text: text.slice(0, 1500) }],
      });
    }
    contents.push({ role: "user", parts: [{ text: message.slice(0, 2000) }] });

    let rawReply = "";
    let lastError = "";

    for (const model of MODELS) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: buildSystemInstruction(storeSnapshot) }],
            },
            contents,
            tools: [{ google_search: {} }],
            generationConfig: {
              maxOutputTokens: 500,
            },
          }),
        }
      );

      if (res.ok) {
        const data = await res.json();
        rawReply =
          data?.candidates?.[0]?.content?.parts
            ?.map((p: { text?: string }) => p?.text || "")
            .join("")
            .trim() || "";
        if (rawReply) break;
      } else {
        lastError = await res.text();
      }
    }

    if (!rawReply) {
      return NextResponse.json(
        {
          reply: `Boss, Gemini API error: ${lastError.slice(0, 160)}`,
          details: lastError.slice(0, 300),
        },
        { status: 502 }
      );
    }

    let cleanReply = rawReply;
    let navigateTo: string | null = null;
    const navMatch = cleanReply.match(/\[\[?NAVIGATE:([a-z-]+)\]?\]/i);
    if (navMatch) {
      navigateTo = navMatch[1].toLowerCase();
      cleanReply = cleanReply.replace(navMatch[0], "").trim();
    }

    return NextResponse.json({ reply: cleanReply, navigateTo });
  } catch (err) {
    return NextResponse.json(
      {
        reply: "Boss, server temporary error vachindhi. Try again!",
        details: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
