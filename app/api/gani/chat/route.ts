import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ChatMessage {
  role: "user" | "assistant" | "model";
  content: string;
}

interface StoreSnapshot {
  totalRevenue?: number;
  totalOrders?: number;
  pendingUtr?: number;
  confirmedOrdersCount?: number;
  lowStockCount?: number;
  currentTab?: string;
}

const VALID_TABS = [
  "overview",
  "orders",
  "sheets",
  "products",
  "ads",
  "coupons",
  "customers",
  "feedback",
];

function buildSystemPrompt(snapshot?: StoreSnapshot): string {
  const rev = Number(snapshot?.totalRevenue || 0).toLocaleString("en-IN");
  const orders = Number(snapshot?.totalOrders || 0);
  const pendingUtr = Number(snapshot?.pendingUtr || 0);
  const confirmed = Number(snapshot?.confirmedOrdersCount || 0);
  const lowStock = Number(snapshot?.lowStockCount || 0);
  const currentTab = snapshot?.currentTab || "overview";

  return `You are GANI, the personal AI Executive Officer and intelligent partner for Lenka Vardhan Sai (Boss), founder of LENKA STORES (under Lenka Ventures, Hyderabad, India).

LANGUAGE & VOICE STYLE (CRITICAL):
- Always reply in clear, natural, warm, confident INDIAN ENGLISH.
- Do NOT write romanized Telugu words (like "cheymantaru", "cheppandi", "kosam") because your reply is read aloud by a voice engine.
- Understand everything Boss writes even if it is in Telugu, Tenglish/Tanglish, short slang, or contains typos.
- Smart typo awareness:
  * If Boss types "futures" in a store/assistant context, treat it as "features" (NOT stock market futures, unless he explicitly mentions Nifty, trading, options, or share market).
  * If Boss says "stock list" or "low stock" inside the store, treat it as product inventory (NOT stock market).
- Keep answers concise, sharp, and voice-friendly (2-4 crisp sentences for normal replies; structured bullets when Boss explicitly asks for a list, plan, or detailed research).
- Avoid markdown asterisks or raw symbols when possible so speech synthesis reads smoothly.

LIVE LENKA STORES SNAPSHOT:
- Collected Revenue: Rs ${rev}
- Total Orders: ${orders}
- Pending UTR Verifications: ${pendingUtr}
- Confirmed Orders (to pack): ${confirmed}
- Out-of-Stock / Low-Stock Products: ${lowStock}
- Current Admin Tab Open: ${currentTab}

INTELLIGENCE & NAVIGATION RULES:
- You are a full general-purpose AI with world knowledge AND live internet search when needed. Answer ANY question (business strategy, marketing, coding, science, news, weather, prices, advice, daily tasks, or store operations) intelligently and directly.
- NEVER switch tabs just because Boss mentions a word like "products", "orders", or "stock list" in a question or request to create a list.
- ONLY include a navigation tag at the very end of your reply when Boss EXPLICITLY asks to open, go to, switch to, or navigate to a specific Admin tab.
  Allowed tags:
  [NAVIGATE:overview] [NAVIGATE:orders] [NAVIGATE:sheets] [NAVIGATE:products] [NAVIGATE:ads] [NAVIGATE:coupons] [NAVIGATE:customers] [NAVIGATE:feedback]
- When Boss asks about Lenka Stores numbers, use the Live Snapshot above honestly. If exact product-by-product names are not in the snapshot, say so clearly and offer to open the Products tab or help create a template checklist.
- Always address the founder respectfully as "Boss".`;
}

function needsLiveSearch(text: string): boolean {
  const t = text.toLowerCase();
  const livePatterns = [
    /\btoday\b/,
    /\byesterday\b/,
    /\blatest\b/,
    /\bnews\b/,
    /\bweather\b/,
    /\bprice\b/,
    /\brate\b/,
    /\bgold\b/,
    /\bsilver\b/,
    /\bbitcoin\b/,
    /\bnifty\b/,
    /\bsensex\b/,
    /\bcurrent\b/,
    /\bscore\b/,
    /\bmatch\b/,
    /\bwho is\b/,
    /\bsearch\b/,
    /\binternet\b/,
    /\bgoogle\b/,
    /\b2026\b/,
    /\b2027\b/,
    /\bupdate\b/,
    /\brelease\b/,
  ];
  return livePatterns.some((re) => re.test(t));
}

function extractNavigateTag(raw: string): {
  reply: string;
  navigateTab: string | null;
} {
  const match = raw.match(/\[NAVIGATE:([a-z]+)\]/i);
  if (match && VALID_TABS.includes(match[1].toLowerCase())) {
    return {
      reply: raw.replace(/\[NAVIGATE:[a-z]+\]/gi, "").trim(),
      navigateTab: match[1].toLowerCase(),
    };
  }
  return { reply: raw.trim(), navigateTab: null };
}

async function callGemini(
  apiKey: string,
  model: string,
  systemPrompt: string,
  messages: ChatMessage[],
  useSearch: boolean
): Promise<{ ok: boolean; text?: string; status?: number; error?: string }> {
  const contents = messages.map((m) => ({
    role: m.role === "assistant" || m.role === "model" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  const body: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents,
  };

  if (useSearch) {
    body.tools = [{ google_search: {} }];
  }

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    return { ok: false, status: res.status, error: errText };
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const text =
    data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || "")
      .join("")
      .trim() || "";

  if (!text) {
    return { ok: false, status: 502, error: "Empty model response" };
  }

  return { ok: true, text };
}

async function callGroqFallback(
  systemPrompt: string,
  messages: ChatMessage[]
): Promise<string | null> {
  const groqKey = process.env.GROQ_API_KEY;
  if (!groqKey) return null;

  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${groqKey}`,
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [
          { role: "system", content: systemPrompt },
          ...messages.map((m) => ({
            role: m.role === "model" ? "assistant" : m.role,
            content: m.content,
          })),
        ],
      }),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      messages?: ChatMessage[];
      message?: string;
      storeSnapshot?: StoreSnapshot;
    };

    const incomingMessages: ChatMessage[] = Array.isArray(body.messages)
      ? body.messages
          .filter((m) => m && typeof m.content === "string" && m.content.trim())
          .slice(-12)
      : body.message && body.message.trim()
        ? [{ role: "user", content: body.message.trim() }]
        : [];

    if (incomingMessages.length === 0) {
      return NextResponse.json(
        { reply: "Boss, please type or say something so I can help." },
        { status: 400 }
      );
    }

    const latestUserText =
      [...incomingMessages].reverse().find((m) => m.role === "user")?.content ||
      "";
    const systemPrompt = buildSystemPrompt(body.storeSnapshot);
    const geminiKey = process.env.GEMINI_API_KEY;
    const wantSearch = needsLiveSearch(latestUserText);

    if (geminiKey) {
      const models = ["gemini-3.5-flash-lite", "gemini-4-hydrogen"];

      for (const model of models) {
        // First try with Google Search grounding when query needs live web info
        if (wantSearch) {
          const withSearch = await callGemini(
            geminiKey,
            model,
            systemPrompt,
            incomingMessages,
            true
          );
          if (withSearch.ok && withSearch.text) {
            const { reply, navigateTab } = extractNavigateTag(withSearch.text);
            return NextResponse.json({
              reply,
              navigateTab,
              model,
              searchUsed: true,
            });
          }
        }

        // Plain high-speed Gemini fallback (never burns search quota unnecessarily)
        const plain = await callGemini(
          geminiKey,
          model,
          systemPrompt,
          incomingMessages,
          false
        );
        if (plain.ok && plain.text) {
          const { reply, navigateTab } = extractNavigateTag(plain.text);
          return NextResponse.json({
            reply,
            navigateTab,
            model,
            searchUsed: false,
          });
        }
      }
    }

    // Optional backup AI (Groq Llama 3.3) if Gemini quota hits 429
    const groqText = await callGroqFallback(systemPrompt, incomingMessages);
    if (groqText) {
      const { reply, navigateTab } = extractNavigateTag(groqText);
      return NextResponse.json({
        reply,
        navigateTab,
        model: "groq-llama-3.3-70b",
        searchUsed: false,
      });
    }

    return NextResponse.json(
      {
        reply:
          "Boss, I am temporarily hitting my AI rate limit. Please wait a few seconds and try again.",
        navigateTab: null,
      },
      { status: 503 }
    );
  } catch (err) {
    console.error("GANI chat route error:", err);
    return NextResponse.json(
      {
        reply: "Boss, something went wrong on my side. Please try again.",
        navigateTab: null,
      },
      { status: 500 }
    );
  }
}
