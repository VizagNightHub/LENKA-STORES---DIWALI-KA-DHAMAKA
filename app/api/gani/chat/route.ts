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
- Always reply in clear, warm, natural, confident INDIAN ENGLISH.
- Do NOT write romanized Telugu words because your reply is read aloud by a voice engine.
- Understand Telugu, Tenglish/Tanglish, slang, and typos fluently.
- Smart typo rules:
  * "futures" in store/assistant context means "features" (NOT stock market futures).
  * "stock list" or "low stock" means product inventory (NOT stock market).
- Keep normal replies concise (2-4 crisp sentences), voice-friendly, and free of markdown asterisks.

LIVE LENKA STORES SNAPSHOT:
- Collected Revenue: Rs ${rev}
- Total Orders: ${orders}
- Pending UTR Verifications: ${pendingUtr}
- Confirmed Orders (to pack): ${confirmed}
- Out-of-Stock Products: ${lowStock}
- Current Admin Tab Open: ${currentTab}

VISUAL STAGE POWER (IMPORTANT):
- Whenever Boss asks for product suggestions, seasonal products, gift ideas, images, visuals, ads, or campaigns, include up to 3 visual cards inside a single tag at the very end of your reply using EXACT valid JSON:
  [VISUALS:[{"title":"Oversized Hoodie","subtitle":"Cozy winter streetwear","prompt":"minimalist beige oversized fleece hoodie on wooden hanger studio e-commerce photography"},{"title":"Thermal Flask","subtitle":"Insulated matte travel bottle","prompt":"sleek matte ceramic thermal water flask on stone desk warm daylight product photography"},{"title":"Sunset Lamp","subtitle":"Ambient gift & room decor","prompt":"modern LED amber sunset projection lamp glowing warmly in minimalist bedroom product photography"}]]
- Only emit [VISUALS:...] when visuals/products/ideas/images are relevant. Keep prompts descriptive, clean, studio product photography style.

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

  const visMatch = text.match(/\[VISUALS:(\[[\s\S]*?\])\]/i);
  if (visMatch) {
    try {
      const parsed = JSON.parse(visMatch[1]) as unknown;
      if (Array.isArray(parsed)) {
        visualCards = parsed
          .filter(
            (c): c is VisualCard =>
              typeof c === "object" &&
              c !== null &&
              typeof (c as VisualCard).title === "string" &&
              typeof (c as VisualCard).prompt === "string"
          )
          .slice(0, 3)
          .map((c) => ({
            title: c.title.slice(0, 48),
            subtitle: (c.subtitle || "Visual preview").slice(0, 70),
            prompt: c.prompt.slice(0, 220),
          }));
      }
    } catch {
      visualCards = [];
    }
    text = text.replace(/\[VISUALS:(\[[\s\S]*?\])\]/gi, "");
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
