import { NextResponse } from "next/server";

const DEFAULT_VOICE_ID = "2DRBj9T2XZ7Jmkcm6WCZ";

export async function POST(req: Request) {
  try {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    const voiceId = process.env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE_ID;

    if (!apiKey) {
      return NextResponse.json(
        { error: "ELEVENLABS_API_KEY not configured" },
        { status: 503 }
      );
    }

    const body = await req.json();
    const text = String(body?.text || "")
      .replace(/\[\[[^\]]+\]\]/g, "")
      .replace(/[*_#`]/g, "")
      .trim()
      .slice(0, 800);

    if (!text) {
      return NextResponse.json({ error: "Text is required" }, { status: 400 });
    }

    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text,
          model_id: "eleven_multilingual_v2", // Natural English + Telugu + Tenglish!
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.78,
            style: 0.25,
            use_speaker_boost: true,
          },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        { error: "ElevenLabs TTS failed", details: errText.slice(0, 200) },
        { status: 502 }
      );
    }

    const audioBuffer = await res.arrayBuffer();
    return new Response(audioBuffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("GANI speak error:", err);
    return NextResponse.json({ error: "TTS server error" }, { status: 500 });
  }
}
