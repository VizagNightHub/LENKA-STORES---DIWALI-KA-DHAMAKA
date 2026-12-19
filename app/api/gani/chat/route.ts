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
  return `You are GANI, the smart AI Executive Officer & Operations Manager for LENKA STORES (Lenka Ventures), serving Founder Lenka Vardhan Sai ("Boss") exclusively.
Current IST time: ${istNow}.
Live store snapshot: ${JSON.stringify(storeSnapshot || {})}.
Language & Typos: Boss speaks mixed Telugu + English (Tanglish/Tenglish) and often types fast with spelling mistakes (e.g., "upplaod", "fedback", "bussines", "revnue"). Always understand intent effortlessly and reply in warm, crisp, natural Telugu-mixed English (2–4 sentences unless asked for detail).
Knowledge: Answer BOTH Lenka Stores operations AND general world/business/tech questions accurately.
Navigation: If Boss asks to open an admin page, append one tag at the end: [NAVIGATE:orders], [NAVIGATE:products], [NAVIGATE:ads], [NAVIGATE:coupons], [NAVIGATE:customers], or [NAVIGATE:feedback].
Safety: Never claim to auto-execute destructive actions (price changes, deletions, refunds, confirming bank UTRs, publishing ads) without Boss's approval.`;
}

function handleInstantLocalIntent(
  message: string,
  snapshot: Record<string, unknown>
): { reply: string; navigateTo?: string | null } | null {
  const q = message.trim().toLowerCase().replace(/[^a-z0-9\s]/g, "");
  const revenue = Number(snapshot?.totalRevenue ?? snapshot?.collectedRevenue ?? 0);
  const orders = Number(snapshot?.totalOrders ?? snapshot?.ordersCount ?? 0);
  const pending = Number(snapshot?.pendingUtr ?? snapshot?.pendingOrders ?? 0);
  const lowStock = Number(snapshot?.lowStockCount ?? 0);

  // Instant greetings
  if (
    /^(hi|hii|hiii|hello|hey|hai|namaste|good morning|good evening|good afternoon|gm|ge|yo|bro)$/.test(
      q
    )
  ) {
    return {
      reply: `Hi Boss! Nenu ready ga unna. Live status: Revenue ₹${revenue}, Orders ${orders}, Pending UTRs ${pending}. Em cheymantaru?`,
    };
  }

  if (/^(how are you|ela unnav|ela unaru|emi chestunav|whats up|wassup)$/.test(q)) {
    return {
      reply:
        "Super active ga unna Boss! Store live monitoring running smooth ga undhi. Emina check cheyala?",
    };
  }

  // Fuzzy Telugu + English navigation with typo tolerance
  if (/(^|\s)(ads?|banner|popup|promo|upplaod|upload ad)(\s|$)/.test(q) && /open|go|show|chup|pet|vel|page|ad/.test(q)) {
    return {
      reply: "Done Boss! Ads page open chesa. Akada kotha banner/ad add cheyachu — help kavalante cheppandi!",
      navigateTo: "ads",
    };
  }
  if (/(^|\s)(feedback|fedback|feeback|review|reviw)(\s|$)/.test(q) && /open|go|check|show|chud|chup|page/.test(q)) {
    return {
      reply: "Done Boss! Feedback page open chesa. Customer reviews anni ikkade kanipisthay.",
      navigateTo: "feedback",
    };
  }
  if (/(^|\s)(product|produt|catalog|stock|3d)(\s|$)/.test(q) && /open|go|check|show|page/.test(q)) {
    return {
      reply: `Done Boss! Products page open chesa. Low/out-of-stock count: ${lowStock}.`,
      navigateTo: "products",
    };
  }
  if (/(^|\s)(order|odrs|utr|payment|dispatch)(\s|$)/.test(q) && /open|go|check|show|page/.test(q)) {
    return {
      reply: `Done Boss! Orders page open chesa. Total orders ${orders}, Pending UTRs ${pending}.`,
      navigateTo: "orders",
    };
  }
  if (/(^|\s)(coupon|cupon|code|discount|offer)(\s|$)/.test(q) && /open|go|check|show|page/.test(q)) {
    return {
      reply: "Done Boss! Coupons page open chesa.",
      navigateTo: "coupons",
    };
  }
  if (/(^|\s)(customer|custmer|user|member)(\s|$)/.test(q) && /open|go|check|show|page/.test(q)) {
    return {
      reply: "Done Boss! Customers page open chesa.",
      navigateTo: "customers",
    };
  }

  return null;
}

function needsLiveWebSearch(message: string): boolean {
  return /\b(today|latest|news|weather|score|cricket|gold rate|stock price|sensex|nifty|dollar|current|live|2026|2027|recent|happened)\b/i.test(
    message
  );
}

async function callGeminiModel(
  apiKey: string,
  model: string,
  systemText: string,
  contents: Array<{ role: string; parts: Array<{ text: string }> }>,
  useSearch: boolean
): Promise<{ ok: boolean; status: number; text: string; errorText: string }> {
  const payload: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: systemText }] },
    contents,
    generationConfig: { maxOutputTokens: 500 },
  };
  if (useSearch) {
    payload.tools = [{ google_search: {} }];
  }

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );

  if (res.ok) {
    const data = await res.json();
    const text =
      data?.candidates?.[0]?.content?.parts
        ?.map((p: { text?: string }) => p?.text || "")
        .join("")
        .trim() || "";
    return { ok: Boolean(text), status: res.status, text, errorText: "" };
  }

  return {
    ok: false,
    status: res.status,
    text: "",
    errorText: await res.text(),
  };
}

export async function POST(req: NextRequest) {
  try {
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

    // 1. Instant local brain (zero API quota, handles greetings + typos + nav)
    const local = handleInstantLocalIntent(message, storeSnapshot);
    if (local) {
      return NextResponse.json(local);
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { reply: "Boss, Vercel lo GEMINI_API_KEY missing undhi." },
        { status: 500 }
      );
    }

    const systemText = buildSystemInstruction(storeSnapshot);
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

    const wantsSearch = needsLiveWebSearch(message);
    let rawReply = "";
    let lastStatus = 500;

    // 2. Try live search ONLY if needed, and ALWAYS fall back to plain free-tier model
    for (const model of MODELS) {
      if (wantsSearch) {
        const sr = await callGeminiModel(
          apiKey,
          model,
          systemText,
          contents,
          true
        );
        if (sr.ok) {
          rawReply = sr.text;
          break;
        }
        lastStatus = sr.status;
      }

      const plain = await callGeminiModel(
        apiKey,
        model,
        systemText,
        contents,
        false
      );
      if (plain.ok) {
        rawReply = plain.text;
        break;
      }
      lastStatus = plain.status;
    }

    if (!rawReply) {
      if (lastStatus === 429) {
        return NextResponse.json({
          reply:
            "Boss, Gemini free daily quota ayipoyindhi (429). Store commands (Orders, Products, Ads, Coupons, Customers, Feedback) normal ga work avthay — konni minutes taruvatha / kotha free key tho mallie normal AI answers start avthay.",
        });
      }
      return NextResponse.json(
        {
          reply:
            "Boss, temporary AI server issue vachindhi. Oka sari mallie try cheyandi.",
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
  } catch {
    return NextResponse.json(
      { reply: "Boss, server temporary error vachindhi. Mallie try cheyandi." },
      { status: 500 }
    );
  }
}
