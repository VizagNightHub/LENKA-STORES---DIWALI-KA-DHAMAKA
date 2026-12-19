import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_PRESENTER_URL =
  "https://lenka-stores-diwali-ka-dhamaka.vercel.app/images/gani-presenter.png";

function getBasicAuthHeader(rawKey: string): string {
  const key = rawKey.trim();
  // D-ID API keys are either "email:secret" or already base64-encoded
  if (key.includes(":")) {
    return `Basic ${Buffer.from(key).toString("base64")}`;
  }
  return `Basic ${key}`;
}

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.DID_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { videoUrl: null, fallback: true, reason: "missing_key" },
        { status: 200 }
      );
    }

    const body = (await req.json()) as {
      text?: string;
      sourceUrl?: string;
    };
    const cleanText = (body.text || "")
      .replace(/[*_#`]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 320);

    if (!cleanText) {
      return NextResponse.json(
        { videoUrl: null, fallback: true, reason: "empty_text" },
        { status: 200 }
      );
    }

    const authHeader = getBasicAuthHeader(apiKey);
    const sourceUrl = body.sourceUrl || DEFAULT_PRESENTER_URL;

    // 1. Create D-ID Talk job
    const createRes = await fetch("https://api.d-id.com/talks", {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        source_url: sourceUrl,
        script: {
          type: "text",
          input: cleanText,
          provider: {
            type: "microsoft",
            voice_id: "en-IN-PrabhatNeural",
          },
        },
        config: {
          fluent: true,
          pad_audio: 0.2,
          stitch: true,
        },
      }),
    });

    if (!createRes.ok) {
      const errText = await createRes.text().catch(() => "");
      console.error("D-ID create failed:", createRes.status, errText);
      return NextResponse.json(
        { videoUrl: null, fallback: true, reason: `create_${createRes.status}` },
        { status: 200 }
      );
    }

    const created = (await createRes.json()) as { id?: string };
    const talkId = created?.id;
    if (!talkId) {
      return NextResponse.json(
        { videoUrl: null, fallback: true, reason: "no_talk_id" },
        { status: 200 }
      );
    }

    // 2. Poll until video is ready (max ~24s)
    for (let attempt = 0; attempt < 16; attempt++) {
      await new Promise((r) => setTimeout(r, 1500));
      const pollRes = await fetch(`https://api.d-id.com/talks/${talkId}`, {
        headers: {
          Authorization: authHeader,
          Accept: "application/json",
        },
        cache: "no-store",
      });

      if (!pollRes.ok) continue;
      const statusData = (await pollRes.json()) as {
        status?: string;
        result_url?: string;
      };

      if (statusData.status === "done" && statusData.result_url) {
        return NextResponse.json({
          videoUrl: statusData.result_url,
          fallback: false,
        });
      }

      if (statusData.status === "error" || statusData.status === "rejected") {
        return NextResponse.json(
          { videoUrl: null, fallback: true, reason: statusData.status },
          { status: 200 }
        );
      }
    }

    return NextResponse.json(
      { videoUrl: null, fallback: true, reason: "timeout" },
      { status: 200 }
    );
  } catch (err) {
    console.error("Avatar video error:", err);
    return NextResponse.json(
      { videoUrl: null, fallback: true, reason: "server_error" },
      { status: 200 }
    );
  }
}
