import { NextRequest } from "next/server";

// Streams Instagram CDN media to the browser (CDNs don't send CORS headers).
// The body is streamed (not buffered), which Netlify and Vercel functions both support.
export const maxDuration = 30;

function allowed(u: URL): boolean {
  if (u.protocol !== "https:") return false;
  const h = u.hostname.toLowerCase();
  if (h.endsWith(".cdninstagram.com") || h.endsWith(".fbcdn.net")) return true;
  const cobalt = process.env.COBALT_API_URL;
  if (cobalt) {
    try {
      if (h === new URL(cobalt).hostname.toLowerCase()) return true;
    } catch {
      /* ignore */
    }
  }
  return false;
}

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("u");
  let target: URL;
  try {
    target = new URL(raw || "");
  } catch {
    return new Response("Bad url", { status: 400 });
  }
  if (!allowed(target)) return new Response("Host not allowed", { status: 403 });
  const upstream = await fetch(target.toString(), {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Referer: "https://www.instagram.com/",
    },
    redirect: "follow",
  });
  if (!upstream.ok || !upstream.body) return new Response(`Upstream error ${upstream.status}`, { status: 502 });
  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": upstream.headers.get("content-type") || "application/octet-stream",
      ...(upstream.headers.get("content-length") ? { "Content-Length": upstream.headers.get("content-length")! } : {}),
      "Cache-Control": "no-store",
    },
  });
}
