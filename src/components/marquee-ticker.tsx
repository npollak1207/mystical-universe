import Link from "next/link";
import { getLatestArticles } from "@/lib/queries";

/**
 * "Now Playing" marquee — a theater-style scrolling ticker of the latest
 * headlines, mounted under the site header. Cached (reads published articles);
 * the scroll is pure CSS and pauses on hover.
 */
export async function MarqueeTicker() {
  const latest = await getLatestArticles(10);
  if (latest.length < 3) return null;

  // Render the list twice so the -50% translate loops seamlessly.
  const items = [...latest, ...latest];

  return (
    <div className="ticker" aria-label="Latest stories">
      <div className="ticker-track">
        {items.map((a, i) => (
          <Link key={`${a.id}-${i}`} href={`/article/${a.slug}`} className="ticker-item" aria-hidden={i >= latest.length}>
            {a.title}
          </Link>
        ))}
      </div>
    </div>
  );
}
