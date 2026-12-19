import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function fetchWikimediaPhoto(query: string): Promise<string | null> {
  try {
    const clean = query
      .replace(/studio|photography|minimalist|product|e-commerce|warm|daylight/gi, "")
      .trim();
    const q = encodeURIComponent(clean || query);
    const res = await fetch(
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${q}&gsrnamespace=6&gsrlimit=5&prop=imageinfo&iiprop=url|mime&iiurlwidth=640&format=json`,
      {
        headers: { "User-Agent": "LenkaStoresAdmin/1.0" },
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            imageinfo?: Array<{
              thumburl?: string;
              url?: string;
              mime?: string;
            }>;
          }
        >;
      };
    };
    const pages = Object.values(data.query?.pages || {});
    for (const p of pages) {
      const info = p.imageinfo?.[0];
      if (info?.mime && /image\/(jpeg|png|webp)/i.test(info.mime)) {
        const found = info.thumburl || info.url;
        if (found) return found;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const prompt = searchParams.get("prompt")?.trim() || "modern product";
  const title = searchParams.get("title")?.trim() || prompt;
  const seed = Number(searchParams.get("seed") || 101);

  // Try Pollinations with timeout; if rate-limited or tiny/error response, fall back to real photo
  try {
    const pollUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
      prompt
    )}?width=640&height=480&nologo=true&seed=${seed}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const res = await fetch(pollUrl, {
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);

    const contentType = res.headers.get("content-type") || "";
    if (res.ok && contentType.startsWith("image/")) {
      const buf = Buffer.from(await res.arrayBuffer());
      // Pollinations rate-limit bee placeholder is usually small or repeated; accept genuine large images
      if (buf.byteLength > 28000) {
        return new NextResponse(buf, {
          status: 200,
          headers: {
            "Content-Type": contentType,
            "Cache-Control": "public, max-age=3600",
          },
        });
      }
    }
  } catch {
    // Fall through to Wikimedia Commons real photo
  }

  const wikiUrl = await fetchWikimediaPhoto(title);
  if (wikiUrl) {
    return NextResponse.redirect(wikiUrl, 302);
  }

  // Final clean SVG fallback so broken icons or cartoon bees NEVER appear
  const safeTitle = title.replace(/[<>&"']/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f1f5f9"/>
        <stop offset="100%" stop-color="#e2e8f0"/>
      </linearGradient>
    </defs>
    <rect width="640" height="480" fill="url(#g)"/>
    <text x="50%" y="48%" text-anchor="middle" font-family="Arial,sans-serif" font-size="26" font-weight="700" fill="#0f172a">${safeTitle}</text>
    <text x="50%" y="56%" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" fill="#64748b">LENKA STORES · Visual Preview</text>
  </svg>`;
  return new NextResponse(svg, {
    status: 200,
    headers: { "Content-Type": "image/svg+xml" },
  });
}
