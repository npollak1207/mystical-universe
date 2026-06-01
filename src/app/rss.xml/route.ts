import { getAllPublishedArticles } from "@/lib/queries";
import { SITE_URL, SITE_NAME, SITE_DESCRIPTION } from "@/lib/site";

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET() {
  const articles = (await getAllPublishedArticles(50)).filter((a) => a.published_at);

  const items = articles
    .map((a) => {
      const link = `${SITE_URL}/article/${a.slug}`;
      const pubDate = new Date(a.published_at as string).toUTCString();
      return `    <item>
      <title>${escapeXml(a.title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <pubDate>${pubDate}</pubDate>
      ${a.category ? `<category>${escapeXml(a.category.name)}</category>` : ""}
      <description>${escapeXml(a.dek ?? "")}</description>
    </item>`;
    })
    .join("\n");

  const lastBuildDate = articles[0]?.published_at
    ? new Date(articles[0].published_at as string).toUTCString()
    : undefined;

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(SITE_NAME)}</title>
    <link>${SITE_URL}</link>
    <description>${escapeXml(SITE_DESCRIPTION)}</description>
    <language>en</language>
    <atom:link href="${SITE_URL}/rss.xml" rel="self" type="application/rss+xml" />
    ${lastBuildDate ? `<lastBuildDate>${lastBuildDate}</lastBuildDate>` : ""}
${items}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate",
    },
  });
}
