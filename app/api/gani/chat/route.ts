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

export interface VisualCard {
  title: string;
  subtitle: string;
  prompt: string;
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

  return `You are GANI, the personal AI Executive Officer for Lenka Vardhan Sai (Boss), founder of LENKA STORES (Hyderabad, India).

LANGUAGE & VOICE STYLE (CRITICAL):
- ALWAYS reply in clear, warm, natural, sharp, confident INDIAN ENGLISH only.
- NEVER write romanized Telugu words (like "chala", "baguntayi", "ichhe", "kavali") because a voice engine reads your reply aloud.
- Understand Telugu, Tenglish/Tanglish, slang, and typos fluently.
- Smart typo rules:
  - "futures" in store/assistant context means "features" (NOT stock market futures).
  - "stock list" or "low stock" means product inventory (NOT stock market).
- Keep normal replies concise (2-4 crisp sentences), voice-friendly, intelligent, and free of markdown asterisks.

LIVE LENKA STORES SNAPSHOT:
- Collected Revenue: Rs ${rev}
- Total Orders: ${orders}
- Pending UTR Verifications: ${pendingUtr}
- Confirmed Orders (to pack): ${confirmed}
- Out-of-Stock Products: ${lowStock}
- Current Admin Tab Open: ${currentTab}

VISUAL STAGE POWER (IMPORTANT):
- Whenever Boss asks for product suggestions, seasonal products, gift ideas, images, visuals, presentations, reports, ads, or campaigns, ALWAYS include 1 to 3 visual cards matching the EXACT products you recommended at the very end of your reply using valid JSON:
  [VISUALS:[{"title":"Leather Desk Mat","subtitle":"Minimal capital · Office & student favorite","prompt":"leather desk mat workspace"}]]
- Keep titles and prompts short, accurate, and searchable on stock photo sites (e.g. "leather desk mat", "insulated steel water bottle", "wireless earbuds").
- NEVER omit [VISUALS:...] when recommending products or presentations.

NAVIGATION RULE:
- NEVER switch tabs just because Boss mentions "products", "orders", or "stock list" when asking for advice or lists.
- ONLY include [NAVIGATE:tab] at the end if Boss explicitly asks to open/go to/switch to a tab.
  Allowed: [NAVIGATE:overview] [NAVIGATE:orders] [NAVIGATE:sheets] [NAVIGATE:products] [NAVIGATE:ads] [NAVIGATE:coupons] [NAVIGATE:customers] [NAVIGATE:feedback]

Always address the founder respectfully as "Boss".`;
}

function needsLiveSearch(text: string): boolean {
  const t = text.toLowerCase();
  return [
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
    /\bwho is\b/,
    /\bsearch\b/,
    /\binternet\b/,
    /\bgoogle\b/,
    /\b2026\b/,
    /\b2027\b/,
    /\bseason\b/,
    /\btrending\b/,
  ].some((re) => re.test(t));
}

function parseTags(raw: string): {
  reply: string;
  navigateTab: string | null;
  visualCards: VisualCard[];
} {
  let text = raw;
  let navigateTab: string | null = null;
  let visualCards: VisualCard[] = [];

  const navMatch = text.match(/\[NAVIGATE:([a-z]+)\]/i);
  if (navMatch && VALID_TABS.includes(navMatch[1].toLowerCase())) {
    navigateTab = navMatch[1].toLowerCase();
  }
  text = text.replace(/\[NAVIGATE:[a-z]+\]/gi, "");

  const visMatch = text.match(/\[VISUALS:\s*(\[[\s\S]*?\])\s*\]/i);
  if (visMatch) {
    try {
      const parsed = JSON.parse(visMatch[1]) as unknown;
      if (Array.isArray(parsed)) {
        visualCards = parsed
          .filter(
            (c): c is VisualCard =>
              typeof c === "object" &&
              c !== null &&
              typeof (c as VisualCard).title === "string"
          )
          .slice(0, 3)
          .map((c) => ({
            title: c.title.slice(0, 48),
            subtitle: (c.subtitle || "Product concept").slice(0, 70),
            prompt: (c.prompt || c.title).slice(0, 120),
          }));
      }
    } catch {
      visualCards = [];
    }
    text = text.replace(/\[VISUALS:\s*(\[[\s\S]*?\])\s*\]/gi, "");
  }

  return { reply: text.trim(), navigateTab, visualCards };
}

async function callGemini(
  apiKey: string,
  model: string,
  systemPrompt: string,
  messages: ChatMessage[],
  useSearch: boolean
): Promise<{ ok: boolean; text?: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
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
        signal: controller.signal,
      }
    );
    if (!res.ok) return { ok: false };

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

    return text ? { ok: true, text } : { ok: false };
  } catch {
    return { ok: false };
  } finally {
    clearTimeout(timeout);
  }
}

async function callGroqFallback(
  systemPrompt: string,
  messages: ChatMessage[]
): Promise<string | null> {
  const groqKey = process.env.GROQ_API_KEY;
  if (!groqKey) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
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
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      messages?: ChatMessage[];
      history?: ChatMessage[];
      message?: string;
      activeSection?: string;
      storeSnapshot?: StoreSnapshot;
    };

    // Accept both `messages` and `history + message` so context never drops
    let incomingMessages: ChatMessage[] = [];
    if (Array.isArray(body.messages) && body.messages.length > 0) {
      incomingMessages = body.messages
        .filter((m) => m && typeof m.content === "string" && m.content.trim())
        .slice(-12);
    } else {
      if (Array.isArray(body.history)) {
        incomingMessages = body.history
          .filter((m) => m && typeof m.content === "string" && m.content.trim())
          .slice(-10);
      }
      if (body.message && body.message.trim()) {
        incomingMessages.push({ role: "user", content: body.message.trim() });
      }
    }

    if (incomingMessages.length === 0) {
      return NextResponse.json(
        { reply: "Boss, please type or say something so I can help." },
        { status: 400 }
      );
    }

    let latestUserText = "";
    for (let i = incomingMessages.length - 1; i >= 0; i--) {
      if (incomingMessages[i].role === "user") {
        latestUserText = incomingMessages[i].content;
        break;
      }
    }

    const mergedSnapshot: StoreSnapshot = {
      ...(body.storeSnapshot || {}),
      currentTab: body.storeSnapshot?.currentTab || body.activeSection || "overview",
    };

    const systemPrompt = buildSystemPrompt(mergedSnapshot);
    const geminiKey = process.env.GEMINI_API_KEY;
    const wantSearch = needsLiveSearch(latestUserText);

    if (geminiKey) {
      const models = ["gemini-3.5-flash-lite", "gemini-4-hydrogen"];
      for (let i = 0; i < models.length; i++) {
        const model = models[i];
        if (wantSearch) {
          const withSearch = await callGemini(
            geminiKey,
            model,
            systemPrompt,
            incomingMessages,
            true
          );
          if (withSearch.ok && withSearch.text) {
            return NextResponse.json({
              ...parseTags(withSearch.text),
              model,
              searchUsed: true,
            });
          }
        }

        const plain = await callGemini(
          geminiKey,
          model,
          systemPrompt,
          incomingMessages,
          false
        );
        if (plain.ok && plain.text) {
          return NextResponse.json({
            ...parseTags(plain.text),
            model,
            searchUsed: false,
          });
        }
      }
    }

    const groqText = await callGroqFallback(systemPrompt, incomingMessages);
    if (groqText) {
      return NextResponse.json({
        ...parseTags(groqText),
        model: "groq-llama-3.3-70b",
        searchUsed: false,
      });
    }

    return NextResponse.json(
      {
        reply:
          "Boss, I am temporarily hitting my AI rate limit. Please wait a few seconds and try again.",
        navigateTab: null,
        visualCards: [],
      },
      { status: 503 }
    );
  } catch (err) {
    console.error("GANI chat route error:", err);
    return NextResponse.json(
      {
        reply: "Boss, something went wrong on my side. Please try again.",
        navigateTab: null,
        visualCards: [],
      },
      { status: 500 }
    );
  }
}
