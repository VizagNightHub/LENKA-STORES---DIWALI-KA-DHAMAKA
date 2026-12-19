import { NextResponse } from "next/server";
import {
  buildGaniSystemPrompt,
  GaniDashboardContext,
} from "@/lib/gani/config";

interface ChatMessageInput {
  role: "user" | "assistant";
  content: string;
}

function extractTextFromInteraction(data: unknown): string {
  const d = data as Record<string, unknown> | null;
  if (!d) return "";
  if (typeof d.output_text === "string" && d.output_text.trim()) {
    return d.output_text.trim();
  }
  const outputs = d.outputs as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(outputs)) {
    for (let i = outputs.length - 1; i >= 0; i--) {
      if (typeof outputs[i]?.text === "string") {
        return String(outputs[i].text).trim();
      }
    }
  }
  return "";
}

export async function POST(req: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "GEMINI_API_KEY missing. Vercel Environment Variables lo add chesi Redeploy cheyandi.",
        },
        { status: 500 }
      );
    }

    const body = await req.json();
    const message = String(body?.message || "").trim();
    const history: ChatMessageInput[] = Array.isArray(body?.history)
      ? body.history.slice(-6)
      : [];
    const context: GaniDashboardContext | undefined = body?.context;

    if (!message) {
      return NextResponse.json(
        { error: "Message is required." },
        { status: 400 }
      );
    }

    // Extended Intelligence: Store Ops + Full World / Business / Tech Knowledge
    const basePrompt = buildGaniSystemPrompt(context);
    const fullSystemPrompt = `${basePrompt}

INTELLIGENCE & INTERNET KNOWLEDGE:
- In addition to managing LENKA STORES, you are a highly intelligent general-purpose AI assistant for Boss Lenka Vardhan Sai.
- You can answer ANY question about the world, business strategy, marketing, e-commerce, technology, coding, finance, India/AP/Telangana trends, current knowledge through December 2026, and beyond using live search when available.
- Keep answers crisp, helpful, friendly, and respectful ("Boss").`;

    // 1. Primary: Google AI Studio v1beta/interactions (matches your API key!)
    const conversationText = history
      .map((h) => `${h.role === "assistant" ? "GANI" : "Boss"}: ${h.content}`)
      .join("\n");

    const interactionInput = `${fullSystemPrompt}\n\nRecent Conversation:\n${conversationText}\nBoss: ${message}`;

    let rawReply = "";
    let lastError = "";

    try {
      const interRes = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/interactions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            model: "gemini-4-hydrogen",
            input: interactionInput,
          }),
        }
      );

      if (interRes.ok) {
        const interData = await interRes.json();
        rawReply = extractTextFromInteraction(interData);
      } else {
        lastError = await interRes.text();
      }
    } catch (e) {
      lastError = String(e);
    }

    // 2. Fallback: Classic generateContent with Live Google Search Grounding
    if (!rawReply) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
        apiKey
      )}`;

      const genRes = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: fullSystemPrompt }] },
          contents: [
            ...history.map((h) => ({
              role: h.role === "assistant" ? "model" : "user",
              parts: [{ text: String(h.content || "").slice(0, 1500) }],
            })),
            { role: "user", parts: [{ text: message.slice(0, 2000) }] },
          ],
          tools: [{ google_search: {} }],
          generationConfig: {
            temperature: 0.65,
            maxOutputTokens: 500,
          },
        }),
      });

      if (genRes.ok) {
        const genData = await genRes.json();
        rawReply =
          genData?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      } else {
        lastError = await genRes.text();
      }
    }

    if (!rawReply) {
      return NextResponse.json(
        {
          reply:
            "Boss, Gemini key temporary error vachindhi. Vercel lo GEMINI_API_KEY check cheyandi.",
          details: lastError.slice(0, 300),
        },
        { status: 502 }
      );
    }

    // Parse optional navigation & reminder tags
    let cleanReply = rawReply;
    let navigateTo: string | null = null;
    let reminderText: string | null = null;

    const navMatch = cleanReply.match(/\[\[NAVIGATE:([a-z-]+)\]\]/i);
    if (navMatch) {
      navigateTo = navMatch[1].toLowerCase();
      cleanReply = cleanReply.replace(navMatch[0], "").trim();
    }

    const remMatch = cleanReply.match(/\[\[REMINDER:([^\]]+)\]\]/i);
    if (remMatch) {
      reminderText = remMatch[1].trim();
      cleanReply = cleanReply.replace(remMatch[0], "").trim();
    }

    return NextResponse.json({
      reply: cleanReply,
      navigateTo,
      reminderText,
    });
  } catch (err) {
    console.error("GANI chat error:", err);
    return NextResponse.json(
      { error: "Internal server error in GANI chat." },
      { status: 500 }
    );
  }
}
