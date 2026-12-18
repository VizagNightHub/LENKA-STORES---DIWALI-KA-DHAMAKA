import { NextResponse } from "next/server";
import {
  buildGaniSystemPrompt,
  GANI_CONFIG,
  GaniDashboardContext,
} from "@/lib/gani/config";

interface ChatMessageInput {
  role: "user" | "assistant";
  content: string;
}

export async function POST(req: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "GEMINI_API_KEY is missing. Add it in Vercel Environment Variables.",
        },
        { status: 500 }
      );
    }

    const body = await req.json();
    const message = String(body?.message || "").trim();
    const history: ChatMessageInput[] = Array.isArray(body?.history)
      ? body.history.slice(-8)
      : [];
    const context: GaniDashboardContext | undefined = body?.context;

    if (!message) {
      return NextResponse.json(
        { error: "Message is required." },
        { status: 400 }
      );
    }

    const systemPrompt = buildGaniSystemPrompt(context);

    const contents = [
      ...history.map((h) => ({
        role: h.role === "assistant" ? "model" : "user",
        parts: [{ text: String(h.content || "").slice(0, 1500) }],
      })),
      {
        role: "user",
        parts: [{ text: message.slice(0, 2000) }],
      },
    ];

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GANI_CONFIG.geminiModel}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    const geminiRes = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: {
          temperature: 0.6,
          maxOutputTokens: 450,
        },
      }),
    });

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      return NextResponse.json(
        { error: "Gemini API error", details: errText.slice(0, 400) },
        { status: 502 }
      );
    }

    const data = await geminiRes.json();
    const rawReply: string =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ||
      "Sorry Boss, ipudu reply generate cheyalekapoya. Oka sari malli try cheyandi.";

    // Parse optional [[NAVIGATE:...]] and [[REMINDER:...]] tags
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
