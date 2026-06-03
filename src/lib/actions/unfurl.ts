"use server";

import { requireProfile } from "@/lib/dal";

export type LinkPreview = { url: string; title: string; description: string; image: string };

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

// Block obvious internal/loopback hosts to limit SSRF.
function isBlockedHost(host: string): boolean {
  const h = host.toLowerCase();
  return (
    h === "localhost" ||
    h === "::1" ||
    h.endsWith(".local") ||
    /^127\./.test(h) ||
    /^10\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^169\.254\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)
  );
}

function metaContent(html: string, prop: string): string {
  const a = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']*)["']`, "i").exec(html);
  if (a?.[1]) return decodeEntities(a[1]);
  const b = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${prop}["']`, "i").exec(html);
  return b?.[1] ? decodeEntities(b[1]) : "";
}

/** Fetch a URL's Open Graph metadata for a link-preview card. */
export async function unfurl(rawUrl: string): Promise<{ preview?: LinkPreview; error?: string }> {
  await requireProfile();
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return { error: "That doesn't look like a valid URL." };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { error: "Only http(s) links." };
  if (isBlockedHost(url.hostname)) return { error: "Can't preview that link." };

  try {
    const res = await fetch(url.toString(), {
      headers: { "User-Agent": "MysticalUniverse/1.0 (+link-preview)", Accept: "text/html" },
      signal: AbortSignal.timeout(5000),
      redirect: "follow",
    });
    if (!res.ok) return { error: "Couldn't reach that link." };
    const html = (await res.text()).slice(0, 120_000);

    const title =
      metaContent(html, "og:title") || (/<title[^>]*>([^<]+)<\/title>/i.exec(html)?.[1] ?? "");
    const description = metaContent(html, "og:description") || metaContent(html, "description");
    const image = metaContent(html, "og:image");

    return {
      preview: {
        url: url.toString(),
        title: decodeEntities(title).trim().slice(0, 300),
        description: description.trim().slice(0, 500),
        image: image.trim(),
      },
    };
  } catch {
    return { error: "Couldn't load a preview." };
  }
}
