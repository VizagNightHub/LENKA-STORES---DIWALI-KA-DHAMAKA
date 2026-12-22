import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function cleanQuery(raw: string): string {
  return raw
    .replace(/[^a-zA-Z0-9\s-]/g, " ")
    .replace(
      /\b(product|photo|image|picture|realistic|studio|background|white|4k|hd|high|quality|shot|view|for|with|and|the|lenka|stores|custom|trending|aesthetic)\b/gi,
      " "
    )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function makeBrandedSvg(title: string): string {
  const safeTitle = escapeXml((title || "Product Visual").slice(0, 34));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0a0704"/>
      <stop offset="100%" stop-color="#1a1108"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="40%" r="48%">
      <stop offset="0%" stop-color="#FF8C1A" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#FF8C1A" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <rect width="512" height="512" fill="url(#glow)"/>
  <rect x="28" y="28" width="456" height="456" rx="28" fill="none" stroke="#FF8C1A" stroke-opacity="0.25" stroke-width="2"/>
  <circle cx="256" cy="215" r="54" fill="none" stroke="#FF8C1A" stroke-opacity="0.6" stroke-width="2" stroke-dasharray="10 8"/>
  <circle cx="256" cy="215" r="22" fill="#FF8C1A" fill-opacity="0.22"/>
  <text x="256" y="330" text-anchor="middle" fill="#FEF3C7" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="600">${safeTitle}</text>
  <text x="256" y="366" text-anchor="middle" fill="#FF8C1A" font-family="system-ui, -apple-system, sans-serif" font-size="13" letter-spacing="3">LENKA STORES</text>
</svg>`;
}

async function tryPexelsPhoto(query: string): Promise<Response | null> {
  const apiKey = process.env.PEXELS_API_KEY;
  if (!apiKey || !query) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(
      query
    )}&per_page=3&orientation=square`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Authorization: apiKey },
    });
    if (!res.ok) return null;

    const data = (await res.json()) as {
      photos?: Array<{
        src?: { medium?: string; large?: string; original?: string };
      }>;
    };

    const photoUrl =
      data?.photos?.[0]?.src?.large ||
      data?.photos?.[0]?.src?.medium ||
      data?.photos?.[0]?.src?.original;
    if (!photoUrl) return null;

    const imgRes = await fetch(photoUrl, { signal: controller.signal });
    if (!imgRes.ok) return null;
    const contentType = imgRes.headers.get("content-type") || "image/jpeg";
    const buf = await imgRes.arrayBuffer();
    if (buf.byteLength < 8000) return null;

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400, s-maxage=86400",
      },
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function tryWikimediaPhoto(query: string): Promise<Response | null> {
  if (!query) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=5&gsrsearch=${encodeURIComponent(
      `${query} filetype:bitmap`
    )}&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=640`;

    const res = await fetch(apiUrl, {
      signal: controller.signal,
      headers: { "User-Agent": "LenkaStoresAdmin/1.0" },
    });
    if (!res.ok) return null;

    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            title?: string;
            imageinfo?: Array<{
              thumburl?: string;
              url?: string;
              mime?: string;
            }>;
          }
        >;
      };
    };

    const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
    for (let i = 0; i < pages.length; i++) {
      const info = pages[i]?.imageinfo?.[0];
      const titleLower = String(pages[i]?.title || "").toLowerCase();
      if (!info || !info.mime || !/^image\/(jpeg|png|webp)$/i.test(info.mime)) {
        continue;
      }
      if (/logo|icon|map|chart|flag|coat_of_arms|diagram|stamp/i.test(titleLower)) {
        continue;
      }
      const imgUrl = info.thumburl || info.url;
      if (!imgUrl) continue;

      const imgRes = await fetch(imgUrl, { signal: controller.signal });
      if (!imgRes.ok) continue;
      const buf = await imgRes.arrayBuffer();
      if (buf.byteLength < 10000) continue;

      return new NextResponse(buf, {
        status: 200,
        headers: {
          "Content-Type": info.mime,
          "Cache-Control": "public, max-age=86400, s-maxage=86400",
        },
      });
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawPrompt = searchParams.get("prompt") || searchParams.get("title") || "";
  const title = searchParams.get("title") || rawPrompt || "Product";
  const keyword = cleanQuery(title) || cleanQuery(rawPrompt);

  // 1) Primary: Lifetime-free real HD product photos from Pexels
  const pexelsRes = await tryPexelsPhoto(keyword);
  if (pexelsRes) return pexelsRes;

  // 2) Secondary: Wikimedia Commons
  const wikiRes = await tryWikimediaPhoto(keyword);
  if (wikiRes) return wikiRes;

  // 3) Clean branded orange SVG fallback
  return new NextResponse(makeBrandedSvg(title), {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
