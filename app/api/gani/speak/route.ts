import { NextResponse } from "next/server";

const DEFAULT_VOICE_ID = "2DRBj9T2XZ7Jmkcm6WCZ";

// Warm-instance cache for repeated short lines (security check, welcome back, etc.)
const PHRASE_CACHE = new Map<string, ArrayBuffer>();
const MAX_CACHE_ENTRIES = 25;

function cacheKeyFor(voiceId: string, text: string): string {
  return `${voiceId}::${text.toLowerCase().trim()}`;
}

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

    // Serve repeated short greetings instantaneously from memory
    const isCacheable = text.length <= 160;
    const key = cacheKeyFor(voiceId, text);
    if (isCacheable && PHRASE_CACHE.has(key)) {
      return new Response(PHRASE_CACHE.get(key)!.slice(0), {
        status: 200,
        headers: {
          "Content-Type": "audio/mpeg",
          "Cache-Control": "no-store",
          "X-Gani-Voice-Cache": "HIT",
        },
      });
    }

    const callElevenLabs = async (modelId: string) =>
      fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(
          voiceId
        )}/stream?optimize_streaming_latency=4&output_format=mp3_44100_64`,
        {
          method: "POST",
          headers: {
            "xi-api-key": apiKey,
            "Content-Type": "application/json",
            Accept: "audio/mpeg",
          },
          body: JSON.stringify({
            text,
            model_id: modelId,
            voice_settings: {
              stability: 0.48,
              similarity_boost: 0.78,
              style: 0.2,
              use_speaker_boost: true,
            },
          }),
        }
      );

    // Primary: ultra-fast Flash v2.5 (supports English + Telugu + Hindi + Tenglish)
    let res = await callElevenLabs("eleven_flash_v2_5");

    // Fallback to multilingual v2 only if flash rejects
    if (!res.ok) {
      res = await callElevenLabs("eleven_multilingual_v2");
    }

    if (!res.ok) {
      const errText = await res.text();
      console.error("ElevenLabs TTS failed:", res.status, errText.slice(0, 200));
      return NextResponse.json(
        { error: "ElevenLabs TTS failed", details: errText.slice(0, 200) },
        { status: 502 }
      );
    }

    if (isCacheable) {
      const audioBuffer = await res.arrayBuffer();
      if (PHRASE_CACHE.size >= MAX_CACHE_ENTRIES) {
        const firstKey = PHRASE_CACHE.keys().next().value;
        if (firstKey) PHRASE_CACHE.delete(firstKey);
      }
      PHRASE_CACHE.set(key, audioBuffer.slice(0));
      return new Response(audioBuffer, {
        status: 200,
        headers: {
          "Content-Type": "audio/mpeg",
          "Cache-Control": "no-store",
          "X-Gani-Voice-Cache": "MISS",
        },
      });
    }

    // Stream longer replies immediately instead of waiting for full download
    return new Response(res.body, {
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
