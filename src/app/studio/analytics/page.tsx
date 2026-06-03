import Link from "next/link";
import { requireRole } from "@/lib/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const WINDOW = 30; // days

function dayStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Minimal dependency-free sparkline. */
function Sparkline({ data, width = 640, height = 80 }: { data: number[]; width?: number; height?: number }) {
  const max = Math.max(1, ...data);
  const step = data.length > 1 ? width / (data.length - 1) : width;
  const points = data.map((v, i) => `${(i * step).toFixed(1)},${(height - (v / max) * (height - 8) - 4).toFixed(1)}`);
  const line = points.join(" ");
  const area = `0,${height} ${line} ${width},${height}`;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="h-20 w-full">
      <polygon points={area} fill="var(--color-accent-soft)" />
      <polyline points={line} fill="none" stroke="var(--color-accent-bright)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export default async function AnalyticsStudio() {
  await requireRole("author");
  const supabase = await createSupabaseServerClient();

  const today = new Date();
  const cutoff = new Date(today);
  cutoff.setDate(today.getDate() - (WINDOW - 1));

  const { data: statRows } = await supabase
    .from("article_view_stats")
    .select("article_id, day, views")
    .gte("day", dayStr(cutoff));
  const rows = (statRows ?? []) as { article_id: string; day: string; views: number }[];

  // Daily totals across the window for the overall trend line.
  const days: string[] = [];
  for (let i = 0; i < WINDOW; i++) {
    const d = new Date(cutoff);
    d.setDate(cutoff.getDate() + i);
    days.push(dayStr(d));
  }
  const dailyTotal = new Map<string, number>(days.map((d) => [d, 0]));

  // Per-article window views + a 7-day vs previous-7-day trend.
  const last7Cut = dayStr(new Date(today.getTime() - 6 * 86400000));
  const prev7Cut = dayStr(new Date(today.getTime() - 13 * 86400000));
  const windowViews = new Map<string, number>();
  const last7 = new Map<string, number>();
  const prev7 = new Map<string, number>();
  for (const r of rows) {
    dailyTotal.set(r.day, (dailyTotal.get(r.day) ?? 0) + r.views);
    windowViews.set(r.article_id, (windowViews.get(r.article_id) ?? 0) + r.views);
    if (r.day >= last7Cut) last7.set(r.article_id, (last7.get(r.article_id) ?? 0) + r.views);
    else if (r.day >= prev7Cut) prev7.set(r.article_id, (prev7.get(r.article_id) ?? 0) + r.views);
  }

  const topIds = [...windowViews.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id]) => id);
  const { data: artData } = topIds.length
    ? await supabase.from("articles").select("id, slug, title, status, view_count").in("id", topIds)
    : { data: [] };
  const byId = new Map(
    ((artData ?? []) as { id: string; slug: string; title: string; status: string; view_count: number }[]).map(
      (a) => [a.id, a],
    ),
  );

  const windowTotal = [...windowViews.values()].reduce((n, v) => n + v, 0);
  const series = days.map((d) => dailyTotal.get(d) ?? 0);

  function trend(id: string): { pct: number; up: boolean } | null {
    const a = last7.get(id) ?? 0;
    const b = prev7.get(id) ?? 0;
    if (b === 0) return a > 0 ? { pct: 100, up: true } : null;
    const pct = Math.round(((a - b) / b) * 100);
    return { pct: Math.abs(pct), up: pct >= 0 };
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-snow">Analytics</h1>
        <p className="mt-2 text-sm text-muted">
          Views over the last {WINDOW} days, from the daily rollup. Newly-published articles need a
          little traffic before they appear.
        </p>
      </div>

      <div className="rounded-2xl border border-line bg-panel p-5">
        <div className="flex items-baseline justify-between">
          <p className="text-xs uppercase tracking-wider text-muted">Views · last {WINDOW} days</p>
          <p className="font-display text-2xl font-bold text-snow">{windowTotal.toLocaleString()}</p>
        </div>
        <div className="mt-3">
          {windowTotal > 0 ? (
            <Sparkline data={series} />
          ) : (
            <p className="py-8 text-center text-sm text-muted">No view data in this window yet.</p>
          )}
        </div>
      </div>

      <section>
        <h2 className="font-display font-semibold text-snow">Top performers</h2>
        {topIds.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-line p-6 text-center text-muted">
            No tracked views yet.
          </p>
        ) : (
          <div className="mt-3 overflow-hidden rounded-2xl border border-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-panel text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3">Article</th>
                  <th className="px-4 py-3 text-right">{WINDOW}d views</th>
                  <th className="px-4 py-3 text-right">7d trend</th>
                  <th className="px-4 py-3 text-right">All-time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {topIds.map((id) => {
                  const a = byId.get(id);
                  const t = trend(id);
                  return (
                    <tr key={id} className="hover:bg-panel">
                      <td className="px-4 py-3">
                        {a ? (
                          <Link href={`/article/${a.slug}`} className="font-medium text-snow hover:text-accent-bright">
                            {a.title}
                          </Link>
                        ) : (
                          <span className="text-muted">(unavailable)</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-snow">
                        {(windowViews.get(id) ?? 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {t ? (
                          <span className={t.up ? "text-accent-bright" : "text-gold"}>
                            {t.up ? "▲" : "▼"} {t.pct}%
                          </span>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted">
                        {(a?.view_count ?? 0).toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
