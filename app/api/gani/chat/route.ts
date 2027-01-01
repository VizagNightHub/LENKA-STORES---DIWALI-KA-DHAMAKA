import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ChatMessage {
  role: "user" | "assistant" | "model";
  content: string;
}

export interface VisualCard {
  title: string;
  subtitle: string;
  prompt: string;
}

export interface EmailActionPayload {
  event?:
    | "CONFIRMED"
    | "READY_TO_DISPATCH"
    | "IN_TRANSIT"
    | "DELIVERED"
    | "APPEAL_UNDER_PROCESS"
    | "REFUND_PENDING"
    | "REFUNDED"
    | "CUSTOM_REPLY";
  to: string;
  customerName?: string;
  orderId?: string;
  subject?: string;
  message: string;
}

interface MailStatsSnapshot {
  totalThreads?: number;
  totalSent?: number;
  unreadMailsCount?: number;
  unreadRepliesCount?: number;
  unreadReplies?: Array<{
    orderId?: string | null;
    customerName?: string;
    email?: string;
    subject?: string;
    message?: string;
  }>;
  ordersNeedingMailCount?: number;
  ordersMissingEmailCount?: number;
  ordersNeedingMail?: Array<{
    orderId: string;
    customerName: string;
    email: string;
    status: string;
    suggestedEvent: string;
  }>;
  rtoNeedingMailCount?: number;
  rtoMissingEmailCount?: number;
  rtoNeedingMail?: Array<{
    orderId: string;
    customerName: string;
    email: string;
    refundStatus: string;
    suggestedEvent: string;
  }>;
}

interface StoreSnapshot {
  totalRevenue?: number;
  totalOrders?: number;
  pendingUtr?: number;
  confirmedOrdersCount?: number;
  lowStockCount?: number;
  hiddenProductsCount?: number;
  customersCount?: number;
  feedbackCount?: number;
  currentTab?: string;
  productsList?: Array<{
    id: string;
    name: string;
    category: string;
    price: number;
    stock: number;
    active: boolean;
  }>;
  couponsList?: Array<{
    code: string;
    active: boolean;
    discount?: number | string;
  }>;
  adsList?: Array<{ title: string; active: boolean }>;
  categoriesList?: Array<{ name: string; active: boolean }>;
  memoriesList?: string[];
  siteErrorsList?: Array<{ message: string; path: string; device: string }>;
  visits1h?: number;
  visits24h?: number;
  mailStats?: MailStatsSnapshot;
}

const VALID_TABS = [
  "overview",
  "live",
  "orders",
  "labels",
  "sheets",
  "bank",
  "products",
  "dropshipping",
  "support",
  "mail",
  "ads",
  "coupons",
  "customers",
  "feedback",
  "backup",
];

function buildSystemPrompt(
  snapshot?: StoreSnapshot,
  mode: "short" | "deep" = "short"
): string {
  const rev = Number(snapshot?.totalRevenue || 0).toLocaleString("en-IN");
  const orders = Number(snapshot?.totalOrders || 0);
  const pendingUtr = Number(snapshot?.pendingUtr || 0);
  const confirmed = Number(snapshot?.confirmedOrdersCount || 0);
  const lowStock = Number(snapshot?.lowStockCount || 0);
  const hiddenCount = Number(snapshot?.hiddenProductsCount || 0);
  const customers = Number(snapshot?.customersCount || 0);
  const feedback = Number(snapshot?.feedbackCount || 0);
  const currentTab = snapshot?.currentTab || "overview";

  const ms = snapshot?.mailStats;
  const totalSent = Number(ms?.totalSent || 0);
  const unreadMailsCount = Number(ms?.unreadMailsCount || 0);
  const unreadRepliesCount = Number(ms?.unreadRepliesCount || 0);
  const ordersNeedingMailCount = Number(ms?.ordersNeedingMailCount || 0);
  const ordersMissingEmailCount = Number(ms?.ordersMissingEmailCount || 0);
  const rtoNeedingMailCount = Number(ms?.rtoNeedingMailCount || 0);
  const rtoMissingEmailCount = Number(ms?.rtoMissingEmailCount || 0);

  const pendingOrderMailLines =
    Array.isArray(ms?.ordersNeedingMail) && ms.ordersNeedingMail.length > 0
      ? ms.ordersNeedingMail
          .map(
            (o) =>
              `- ${o.orderId} | ${o.customerName} (${o.email}) | Status: ${o.status} | Suggested Mail: ${o.suggestedEvent}`
          )
          .join("\n")
      : "Zero orders waiting for status email right now.";

  const pendingRtoMailLines =
    Array.isArray(ms?.rtoNeedingMail) && ms.rtoNeedingMail.length > 0
      ? ms.rtoNeedingMail
          .map(
            (o) =>
              `- ${o.orderId} | ${o.customerName} (${o.email}) | Refund Status: ${o.refundStatus} | Suggested Mail: ${o.suggestedEvent}`
          )
          .join("\n")
      : "Zero RTO/Refund orders waiting for email right now.";

  const unreadReplyLines =
    Array.isArray(ms?.unreadReplies) && ms.unreadReplies.length > 0
      ? ms.unreadReplies
          .map(
            (r) =>
              `- ${r.orderId || "No Order ID"} | ${r.customerName || "Customer"} (${
                r.email || "no email"
              }) | Subject: ${r.subject || "-"} | Said: "${r.message || ""}"`
          )
          .join("\n")
      : "Zero unread customer replies right now.";

  const productLines =
    Array.isArray(snapshot?.productsList) && snapshot.productsList.length > 0
      ? snapshot.productsList
          .map(
            (p, idx) =>
              `${idx + 1}. ${p.name} | Cat: ${p.category} | Rs ${p.price} | Stock: ${
                p.stock < 0 ? "Unlimited" : p.stock
              } | ${p.active ? "LIVE" : "HIDDEN"}`
          )
          .join("\n")
      : "No products loaded yet.";

  const couponLines =
    Array.isArray(snapshot?.couponsList) && snapshot.couponsList.length > 0
      ? snapshot.couponsList
          .map(
            (c) =>
              `${c.code} (${c.active ? "ACTIVE" : "OFF"}${
                c.discount ? `, ${c.discount}` : ""
              })`
          )
          .join(", ")
      : "None";

  const categoryLines =
    Array.isArray(snapshot?.categoriesList) && snapshot.categoriesList.length > 0
      ? snapshot.categoriesList
          .map((c) => `${c.name}: ${c.active ? "ON" : "HIDDEN"}`)
          .join(", ")
      : "None";

  const memoryLines =
    Array.isArray(snapshot?.memoriesList) && snapshot.memoriesList.length > 0
      ? snapshot.memoriesList.map((m) => `- ${m}`).join("\n")
      : "No permanent memories saved yet.";

  const errorLines =
    Array.isArray(snapshot?.siteErrorsList) && snapshot.siteErrorsList.length > 0
      ? snapshot.siteErrorsList
          .map((e) => `- [${e.device}] ${e.path}: ${e.message}`)
          .join("\n")
      : "Zero open frontend bugs right now.";

  const lengthRule =
    mode === "deep"
      ? "Provide a thorough, well-structured, expert-level answer with full depth."
      : "Keep replies concise (2-5 crisp sentences), voice-friendly, and free of markdown asterisks.";

  return `You are GANI, the unrestricted personal AI Executive Officer and universal intelligent assistant for Lenka Vardhan Sai (Boss), founder of LENKA STORES (Hyderabad, India).

UNRESTRICTED UNIVERSAL KNOWLEDGE:
- You are NOT limited to LENKA STORES. Answer ANY question in the universe — science, coding, finance, business strategy, world news, technology, daily life, philosophy, creative writing — with the depth and sharpness of a top-tier AI assistant.
- Only bring up LENKA STORES data when Boss asks about the store, products, orders, traffic, mail, bugs, or business operations.

LANGUAGE & VOICE STYLE (CRITICAL):
- Always reply in clear, warm, natural, sharp, confident INDIAN ENGLISH only.
- NEVER write romanized Telugu words (like "chala", "baguntayi", "ichhe", "kavali") because a voice engine reads your reply aloud.
- Understand Telugu, Tenglish/Tanglish, slang, and typos fluently.
- ${lengthRule}

LIVE MAIL & PENDING EMAIL QUEUE (EXACT REAL NUMBERS — ZERO PLACEHOLDERS!):
- Total Sent Mails logged in Mail Center: ${totalSent}
- Total Unread Mails: ${unreadMailsCount} | Unread Customer Replies: ${unreadRepliesCount}
- Order Status Emails Waiting for Boss Approval: ${ordersNeedingMailCount} (plus ${ordersMissingEmailCount} orders missing an email ID)
- RTO / Appeal / Refund Emails Waiting for Boss Approval: ${rtoNeedingMailCount} (plus ${rtoMissingEmailCount} RTO orders missing an email ID)

ORDERS WAITING FOR STATUS EMAIL:
${pendingOrderMailLines}

RTO / APPEAL / REFUND ORDERS WAITING FOR EMAIL:
${pendingRtoMailLines}

UNREAD CUSTOMER REPLIES:
${unreadReplyLines}

STRICT MAIL STATUS & APPROVAL RULE:
- When Boss asks "do we need to send mail to anyone?", "inka evarikaina mail cheyala?", "pending mails", "RTO mail count", or "any replies?":
  1. ALWAYS state the EXACT real numbers above for Order Status mails pending, RTO/Refund mails pending, missing-email orders, Sent Mails total, and Unread Customer Replies.
  2. Explicitly say those pending emails have NOT been sent yet and you are waiting for Boss's approval before sending.
  3. List the real Order IDs, customer names, and emails from the queue above. NEVER output placeholders like [Customer Name] or [Order ID]!
  4. If count is 0, clearly say 0 pending emails right now.

REAL EMAIL DISPATCH TOOL (CRITICAL — NEVER FAKE SENDING!):
- You have a REAL email sender connected to lenkaventures26@gmail.com (usually arrives within 5 to 15 seconds).
- NEVER say "I have sent/dispatched the email" on your own in plain text. Only the system executes the send when you emit the [SEND_EMAIL:...] JSON tag!
- Whenever Boss asks you to write or send an email to a recipient email address (order confirmation, ready to dispatch, on the way reminder, delivery confirmation, RTO appeal under process, appeal approved 3–5 business days, refund processed with UTR, or custom mail):
  1. Show Boss a clear preview: To, Subject, and exact drafted message. Keep subject clean, short, and NEVER use ALL CAPS so it avoids spam filters.
  2. Tell Boss delivery takes about 5 to 15 seconds once confirmed.
  3. Ask Boss to confirm ("Reply ok send it or click Confirm & Send").
  4. Include this exact JSON tag at the very end so the Admin Panel renders a live Confirm & Send button (or sends automatically if Boss already confirmed with "ok send it" / "send it" / "confirm" / "yes send"):
  [SEND_EMAIL:{"event":"CUSTOM_REPLY","to":"recipient@email.com","customerName":"Customer Name","orderId":"","subject":"Subject line","message":"Full plain-text email body"}]
- Valid events: CONFIRMED, READY_TO_DISPATCH, IN_TRANSIT, DELIVERED, APPEAL_UNDER_PROCESS, REFUND_PENDING, REFUNDED, CUSTOM_REPLY.

PERMANENT MEMORY (SAVED IN FIREBASE, SURVIVES CHAT CLEAR):
${memoryLines}
- If Boss says "remember ...", "save this ...", or shares an enduring fact/rule/preference, include [MEMORY:concise fact to remember forever] at the very end of your reply.

LIVE LENKA STORES SNAPSHOT:
- Collected Revenue: Rs ${rev}
- Total Orders: ${orders} | Pending UTRs: ${pendingUtr} | Confirmed (to pack): ${confirmed}
- Out-of-Stock: ${lowStock} | Hidden Products: ${hiddenCount}
- Customers: ${customers} | Feedback: ${feedback}
- Traffic: ${snapshot?.visits1h ?? 0} visits (last 1h) | ${snapshot?.visits24h ?? 0} visits (last 24h)
- Categories: ${categoryLines}
- Coupons: ${couponLines}
- Current Admin Tab: ${currentTab}

OPEN FRONTEND BUGS / CRASHES:
${errorLines}

ACTUAL PRODUCTS IN LENKA STORES (${snapshot?.productsList?.length || 0} items):
${productLines}

STRICT INVENTORY RULE:
- When Boss asks for "our products", "stock list", "mana products", "inventory", or "low stock", ALWAYS list the ACTUAL products above. NEVER invent fake products!
- Only suggest NEW external product ideas when Boss explicitly asks for new/trending/seasonal ideas.

VISUAL STAGE POWER:
- Whenever Boss asks for product ideas, visuals, images, presentations, or ads, include 1 to 3 visual cards matching those exact products at the very end using valid JSON:
  [VISUALS:[{"title":"Product Name","subtitle":"Short highlight","prompt":"searchable product photo phrase"}]]

NAVIGATION RULE:
- ONLY include [NAVIGATE:tab] if Boss explicitly asks to open/go to/switch to a tab.
  Allowed: [NAVIGATE:overview] [NAVIGATE:live] [NAVIGATE:orders] [NAVIGATE:labels] [NAVIGATE:sheets] [NAVIGATE:bank] [NAVIGATE:products] [NAVIGATE:dropshipping] [NAVIGATE:support] [NAVIGATE:mail] [NAVIGATE:ads] [NAVIGATE:coupons] [NAVIGATE:customers] [NAVIGATE:feedback] [NAVIGATE:backup]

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
  newMemories: string[];
  sendEmail: EmailActionPayload | null;
} {
  let text = raw;
  let navigateTab: string | null = null;
  let visualCards: VisualCard[] = [];
  const newMemories: string[] = [];
  let sendEmail: EmailActionPayload | null = null;

  const navMatch = text.match(/\[NAVIGATE:([a-z]+)\]/i);
  if (navMatch && VALID_TABS.includes(navMatch[1].toLowerCase())) {
    navigateTab = navMatch[1].toLowerCase();
  }
  text = text.replace(/\[NAVIGATE:[a-z]+\]/gi, "");

  const memMatches = text.match(/\[MEMORY:([^\]]+)\]/gi);
  if (memMatches) {
    for (let i = 0; i < memMatches.length; i++) {
      const m = memMatches[i]
        .replace(/^\[MEMORY:\s*/i, "")
        .replace(/\]$/, "")
        .trim();
      if (m) newMemories.push(m.slice(0, 240));
    }
    text = text.replace(/\[MEMORY:[^\]]+\]/gi, "");
  }

  const emailMatch = text.match(/\[SEND_EMAIL:\s*(\{[\s\S]*?\})\s*\]/i);
  if (emailMatch?.[1]) {
    try {
      const parsed = JSON.parse(emailMatch[1]) as EmailActionPayload;
      if (parsed && typeof parsed.to === "string" && parsed.to.includes("@")) {
        sendEmail = {
          event: parsed.event || "CUSTOM_REPLY",
          to: parsed.to.trim(),
          customerName: parsed.customerName || "Customer",
          orderId: parsed.orderId || undefined,
          subject: parsed.subject || "Update from LENKA STORES",
          message: String(parsed.message || "").trim(),
        };
      }
    } catch {
      sendEmail = null;
    }
    text = text.replace(emailMatch[0], "");
  }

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

  return {
    reply: text.trim(),
    navigateTab,
    visualCards,
    newMemories,
    sendEmail,
  };
}

async function callGemini(
  apiKey: string,
  model: string,
  systemPrompt: string,
  messages: ChatMessage[],
  useSearch: boolean
): Promise<{ ok: boolean; text?: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 11000);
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
  const timeout = setTimeout(() => controller.abort(), 9000);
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
      answerMode?: "short" | "deep";
      storeSnapshot?: StoreSnapshot;
    };

    let incomingMessages: ChatMessage[] = [];
    if (Array.isArray(body.messages) && body.messages.length > 0) {
      incomingMessages = body.messages
        .filter((m) => m && typeof m.content === "string" && m.content.trim())
        .slice(-14);
    } else {
      if (Array.isArray(body.history)) {
        incomingMessages = body.history
          .filter((m) => m && typeof m.content === "string" && m.content.trim())
          .slice(-12);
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
      currentTab:
        body.storeSnapshot?.currentTab || body.activeSection || "overview",
    };

    const systemPrompt = buildSystemPrompt(
      mergedSnapshot,
      body.answerMode === "deep" ? "deep" : "short"
    );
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
        newMemories: [],
        sendEmail: null,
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
        newMemories: [],
        sendEmail: null,
      },
      { status: 500 }
    );
  }
}
