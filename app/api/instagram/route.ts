import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 30;

const REEL_RE = /instagram\.com\/(?:[A-Za-z0-9_.]+\/)?(?:reel|reels|p|tv)\/([A-Za-z0-9_-]{5,})/i;
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

interface Found {
  mediaUrl: string;
  source: string;
  kind: "video" | "audio";
}

async function timedFetch(url: string, init: RequestInit = {}, ms = 9000) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal, cache: "no-store" });
  } finally {
    clearTimeout(id);
  }
}

/** Provider 1: a Cobalt instance (self-hosted or one you have a key for). */
async function viaCobalt(url: string): Promise<Found | null> {
  const api = process.env.COBALT_API_URL;
  if (!api) return null;
  const headers: Record<string, string> = { Accept: "application/json", "Content-Type": "application/json" };
  if (process.env.COBALT_API_KEY) headers.Authorization = `Api-Key ${process.env.COBALT_API_KEY}`;
  const res = await timedFetch(api, {
    method: "POST",
    headers,
    body: JSON.stringify({ url, downloadMode: "audio", audioFormat: "mp3", audioBitrate: "320" }),
  });
  if (!res.ok) return null;
  const j = await res.json();
  if ((j.status === "tunnel" || j.status === "redirect") && j.url) return { mediaUrl: j.url, source: "cobalt", kind: "audio" };
  if (j.status === "picker" && j.audio) return { mediaUrl: j.audio, source: "cobalt", kind: "audio" };
  return null;
}

/** Provider 2: Instagram's public web GraphQL endpoint. */
async function viaGraphql(code: string): Promise<Found | null> {
  const variables = JSON.stringify({ shortcode: code, fetch_tagged_user_count: null, hoisted_comment_id: null, hoisted_reply_id: null });
  const res = await timedFetch(
    `https://www.instagram.com/graphql/query/?doc_id=8845758582119845&variables=${encodeURIComponent(variables)}`,
    {
      headers: {
        "User-Agent": UA,
        Accept: "*/*",
        "Accept-Language": "en-US,en;q=0.9",
        "X-IG-App-ID": "936619743392459",
        "X-Requested-With": "XMLHttpRequest",
        "Sec-Fetch-Site": "same-origin",
        Referer: `https://www.instagram.com/reel/${code}/`,
      },
    }
  );
  if (!res.ok) return null;
  const text = await res.text();
  try {
    const j = JSON.parse(text);
    const media = j?.data?.xdt_shortcode_media || j?.data?.shortcode_media;
    if (media?.video_url) return { mediaUrl: media.video_url, source: "instagram-graphql", kind: "video" };
  } catch {
    /* not JSON (login wall) */
  }
  return null;
}

/** Provider 3: the public embed page, which often carries the video URL. */
async function viaEmbed(code: string): Promise<Found | null> {
  const res = await timedFetch(`https://www.instagram.com/p/${code}/embed/captioned/`, {
    headers: { "User-Agent": UA, Accept: "text/html", "Accept-Language": "en-US,en;q=0.9" },
  });
  if (!res.ok) return null;
  const html = await res.text();
  const candidates = [
    /"video_url":"((?:[^"\\]|\\.)+)"/,
    /\\"video_url\\":\\"((?:[^"\\]|\\\\.)+?)\\"/,
    /<video[^>]+src="([^"]+)"/,
  ];
  for (const re of candidates) {
    const m = html.match(re);
    if (!m) continue;
    let u = m[1];
    for (let i = 0; i < 3 && /\\/.test(u); i++) {
      try {
        u = JSON.parse(`"${u}"`);
      } catch {
        u = u.replace(/\\\//g, "/").replace(/\\u0026/g, "&");
      }
    }
    u = u.replace(/&amp;/g, "&");
    if (/^https:\/\//.test(u)) return { mediaUrl: u, source: "instagram-embed", kind: "video" };
  }
  return null;
}

export async function POST(req: NextRequest) {
  let url = "";
  try {
    url = String((await req.json())?.url || "").trim();
  } catch {
    /* ignore */
  }
  const m = url.match(REEL_RE);
  if (!m) {
    return NextResponse.json({ error: "Ye Instagram Reel ka sahi link nahi lag raha. Example: https://www.instagram.com/reel/XXXX/" }, { status: 400 });
  }
  const code = m[1];
  const clean = `https://www.instagram.com/reel/${code}/`;
  const tried: string[] = [];
  const providers: [string, () => Promise<Found | null>][] = [
    ["cobalt", () => viaCobalt(clean)],
    ["graphql", () => viaGraphql(code)],
    ["embed", () => viaEmbed(code)],
  ];
  for (const [name, fn] of providers) {
    try {
      const found = await fn();
      if (found) return NextResponse.json(found);
      tried.push(name);
    } catch {
      tried.push(name);
    }
  }
  return NextResponse.json(
    {
      error:
        "Instagram ne is reel ka audio dene se mana kar diya (private reel, ya Instagram ne server ko block kiya). Reel ko apne phone/PC par save karke 'Upload file' se daal dein — wo hamesha chalega.",
      tried,
    },
    { status: 502 }
  );
}
