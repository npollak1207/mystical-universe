/**
 * Seeds The Mystical Universe with categories, movie/show titles, collections,
 * a demo admin author, and 10 sample articles (reviews, lists, explainers) so
 * the UI has rich content to render.
 *
 * Run:  npm run seed
 * (loads .env.local via tsx --env-file; requires SUPABASE_SERVICE_ROLE_KEY)
 *
 * Idempotent: categories/titles/collections upsert by slug; articles are
 * skipped if their slug already exists.
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  console.error("Copy .env.local.example → .env.local and fill it in first.");
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const ADMIN_EMAIL = "admin@mysticaluniverse.test";
const ADMIN_PASSWORD = "ChangeMe!2026";

const img = (seed: string, w = 1200, h = 675) => `https://picsum.photos/seed/${seed}/${w}/${h}`;

const CATEGORIES = [
  { slug: "movies", name: "Movies", accent_color: "#6d3cf5", sort_order: 1, description: "Reviews, breakdowns, and box-office talk." },
  { slug: "tv", name: "TV", accent_color: "#06adc9", sort_order: 2, description: "Episodes, seasons, and series deep dives." },
  { slug: "reviews", name: "Reviews", accent_color: "#e6197f", sort_order: 3, description: "Our verdicts, scored." },
  { slug: "theories", name: "Theories", accent_color: "#e89400", sort_order: 4, description: "Fan theories, easter eggs, and what-ifs." },
  { slug: "sci-fi-fantasy", name: "Sci-Fi & Fantasy", accent_color: "#7c5cff", sort_order: 5, description: "Worlds beyond our own." },
  { slug: "the-unexplained", name: "The Unexplained", accent_color: "#0fb5a6", sort_order: 6, description: "The strange stories behind the screen." },
];

const TITLES = [
  { slug: "dune-part-two", name: "Dune: Part Two", kind: "movie", release_date: "2024-03-01", where_to_watch: "Max", synopsis: "Paul Atreides unites with the Fremen to wage war against House Harkonnen." },
  { slug: "severance", name: "Severance", kind: "tv", release_date: "2022-02-18", where_to_watch: "Apple TV+", synopsis: "Office workers surgically divide their memories between work and home." },
  { slug: "the-last-of-us", name: "The Last of Us", kind: "tv", release_date: "2023-01-15", where_to_watch: "Max", synopsis: "A smuggler escorts a teenage girl across a post-pandemic America." },
  { slug: "oppenheimer", name: "Oppenheimer", kind: "movie", release_date: "2023-07-21", where_to_watch: "Peacock", synopsis: "The story of J. Robert Oppenheimer and the making of the atomic bomb." },
  { slug: "stranger-things", name: "Stranger Things", kind: "tv", release_date: "2016-07-15", where_to_watch: "Netflix", synopsis: "Kids in a small town confront supernatural forces and secret labs." },
];

const COLLECTIONS = [
  { slug: "dune-universe", name: "The Dune Universe", sort_order: 1, description: "Everything Arrakis — reviews, lore, and theories from across the saga." },
  { slug: "awards-season-2026", name: "Awards Season 2026", sort_order: 2, description: "The films and performances everyone's arguing about this year." },
  { slug: "best-of-sci-fi", name: "Best of Sci-Fi", sort_order: 3, description: "Our favorite worlds beyond our own." },
];

type Seed = {
  slug: string;
  title: string;
  dek: string;
  category: string;
  kind?: "standard" | "review" | "list";
  featured?: boolean;
  titleSlug?: string;
  collections?: string[];
  review?: { score: number; verdict: string; pros: string[]; cons: string[]; whereToWatch?: string };
  body: string;
};

const ARTICLES: Seed[] = [
  {
    slug: "dune-part-two-review",
    title: "Dune: Part Two Review — A Sci-Fi Epic for the Ages",
    dek: "Denis Villeneuve's second chapter is bigger, bolder, and almost unbearably tense.",
    category: "reviews",
    kind: "review",
    featured: true,
    titleSlug: "dune-part-two",
    collections: ["dune-universe", "best-of-sci-fi", "awards-season-2026"],
    review: {
      score: 9.2,
      verdict: "A rare blockbuster that's as thoughtful as it is overwhelming — see it on the biggest screen you can find.",
      pros: ["Jaw-dropping IMAX spectacle", "Career-best performances", "A score that rattles your chest"],
      cons: ["Dense for newcomers", "A few subplots feel rushed"],
      whereToWatch: "Max",
    },
    body: `## The spice must flow\n\n*Dune: Part Two* picks up exactly where the first film left off, and immediately raises the stakes.\n\n## Spectacle with a brain\n\nVilleneuve refuses to dumb anything down. The sandworm-riding sequence alone is worth the ticket.\n\n## The verdict\n\nThis is **event cinema** done right — patient, political, and gorgeous.`,
  },
  {
    slug: "severance-season-2-review",
    title: "Severance Season 2 Review — Still the Smartest Show on TV",
    dek: "The mystery box deepens without losing its ice-cold sense of dread.",
    category: "reviews",
    kind: "review",
    featured: true,
    titleSlug: "severance",
    review: {
      score: 8.8,
      verdict: "A worthy, unsettling return that trusts its audience completely.",
      pros: ["Hypnotic direction", "Adam Scott is phenomenal", "Every frame is intentional"],
      cons: ["Slow-burn pacing won't suit everyone"],
      whereToWatch: "Apple TV+",
    },
    body: `## Back to the severed floor\n\nSeason 2 wastes no time reminding you how strange Lumon really is.\n\n## What works\n\nThe show's control of tone is unmatched on television right now.\n\n> Praise Kier.`,
  },
  {
    slug: "10-best-sci-fi-movies-of-the-decade",
    title: "The 10 Best Sci-Fi Movies of the Decade",
    dek: "From desert planets to looping timelines, the films that defined modern sci-fi.",
    category: "sci-fi-fantasy",
    kind: "list",
    featured: true,
    collections: ["best-of-sci-fi"],
    body: `## Dune: Part Two\n\nThe new benchmark for the genre.\n\n## Everything Everywhere All at Once\n\nThe multiverse, but make it heartbreaking.\n\n## Arrival\n\nLanguage as a weapon — and a gift.\n\n## Blade Runner 2049\n\nProof a sequel can out-dream the original.\n\n## Annihilation\n\nBeautiful, terrifying, and impossible to shake.`,
  },
  {
    slug: "7-fan-theories-that-actually-came-true",
    title: "7 Fan Theories That Actually Came True",
    dek: "Sometimes the internet calls it years before the writers do.",
    category: "theories",
    kind: "list",
    body: `## The hidden twin\n\nFans spotted it in the background of episode three.\n\n## The villain was right all along\n\nA rewatch reveals the clues were everywhere.\n\n## The time loop\n\nThe show told us in the very first scene.`,
  },
  {
    slug: "oppenheimer-ending-explained",
    title: "The Ending of Oppenheimer, Explained",
    dek: "That final conversation reframes the entire film. Here's what it means.",
    category: "movies",
    titleSlug: "oppenheimer",
    featured: true,
    collections: ["awards-season-2026"],
    body: `## A chain reaction that never stops\n\nNolan's closing image is a gut-punch of dramatic irony.\n\n## What Einstein really said\n\n||Oppenheimer believes he may have started a reaction that could one day destroy the world.||\n\n## Why it lands\n\nThe film argues the bomb was never really the climax — the guilt was.`,
  },
  {
    slug: "stranger-things-season-5-best-yet",
    title: "Why Stranger Things Season 5 Could Be the Best Yet",
    dek: "The final season is set up to pay off a decade of mysteries.",
    category: "tv",
    titleSlug: "stranger-things",
    body: `## The endgame begins\n\nEverything has been building to Hawkins' last stand.\n\n## Threads to resolve\n\n- Will's connection to the Upside Down\n- Eleven's powers\n- Vecna's true plan`,
  },
  {
    slug: "the-multiverse-theory-that-changes-everything",
    title: "The Multiverse Theory That Changes Everything",
    dek: "If every choice spawns a new universe, what does that mean for the stories we love?",
    category: "theories",
    collections: ["best-of-sci-fi"],
    body: `## Infinite timelines\n\nThe multiverse has gone from fringe physics to box-office gold.\n\n## The storytelling problem\n\nWhen anything can happen, why should we care? The best films find an answer.`,
  },
  {
    slug: "the-last-of-us-season-2-review",
    title: "The Last of Us Season 2 Review — Brutal and Beautiful",
    dek: "An adaptation that isn't afraid to break your heart all over again.",
    category: "reviews",
    kind: "review",
    titleSlug: "the-last-of-us",
    review: {
      score: 8.5,
      verdict: "Faithful where it counts and bold where it dares — a devastating watch.",
      pros: ["Stunning production design", "Fearless storytelling"],
      cons: ["Brutal even by the show's standards", "A jarring time jump"],
      whereToWatch: "Max",
    },
    body: `## No easy answers\n\nSeason 2 leans into the moral murk that made the games legendary.\n\n## The verdict\n\nNot comfort viewing — but unforgettable.`,
  },
  {
    slug: "the-real-history-behind-oppenheimer",
    title: "The Real History Behind Oppenheimer",
    dek: "How much of Nolan's epic actually happened? More than you'd think.",
    category: "the-unexplained",
    titleSlug: "oppenheimer",
    body: `## Fact vs. film\n\nThe Trinity test, the security hearing, the rivalry with Strauss — all real.\n\n## What was changed\n\nTimelines were compressed, but the emotional truth holds up.`,
  },
  {
    slug: "5-underrated-shows-youre-not-watching",
    title: "5 Underrated Shows You're Not Watching (But Should Be)",
    dek: "Hidden gems buried under the algorithm — give these a shot.",
    category: "tv",
    kind: "list",
    body: `## Severance\n\nIf you somehow missed it, fix that today.\n\n## Scavengers Reign\n\nThe most imaginative sci-fi animation in years.\n\n## The Leftovers\n\nThe best show about grief ever made.`,
  },
];

async function main() {
  console.log("→ Upserting categories…");
  const { error: catErr } = await supabase.from("categories").upsert(CATEGORIES, { onConflict: "slug" });
  if (catErr) throw catErr;

  console.log("→ Upserting titles…");
  const { error: titErr } = await supabase.from("titles").upsert(TITLES.map((t) => ({ ...t, poster_url: img(`${t.slug}-poster`, 600, 900) })), { onConflict: "slug" });
  if (titErr) throw titErr;

  console.log("→ Upserting collections…");
  const { error: colErr } = await supabase.from("collections").upsert(COLLECTIONS.map((c) => ({ ...c, cover_image_url: img(`${c.slug}-cover`, 1200, 600) })), { onConflict: "slug" });
  if (colErr) throw colErr;

  console.log("→ Ensuring demo admin author…");
  const { data: list } = await supabase.auth.admin.listUsers();
  let userId = list?.users.find((u) => u.email === ADMIN_EMAIL)?.id;
  if (!userId) {
    const { data, error } = await supabase.auth.admin.createUser({
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
      email_confirm: true,
      user_metadata: { display_name: "The Critic", username: "thecritic" },
    });
    if (error) throw error;
    userId = data.user.id;
    console.log(`   created ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
  } else {
    console.log(`   ${ADMIN_EMAIL} already exists`);
  }
  await supabase.from("profiles").update({ role: "admin", display_name: "The Critic" }).eq("id", userId);

  // Lookup maps.
  const { data: cats } = await supabase.from("categories").select("id, slug");
  const catBySlug = new Map((cats ?? []).map((c) => [c.slug, c.id]));
  const { data: titles } = await supabase.from("titles").select("id, slug");
  const titleBySlug = new Map((titles ?? []).map((t) => [t.slug, t.id]));
  const { data: cols } = await supabase.from("collections").select("id, slug");
  const colBySlug = new Map((cols ?? []).map((c) => [c.slug, c.id]));

  console.log("→ Inserting sample articles…");
  let i = 0;
  for (const a of ARTICLES) {
    const { data: existing } = await supabase.from("articles").select("id").eq("slug", a.slug).maybeSingle();
    if (existing) {
      console.log(`   skip (exists): ${a.slug}`);
      i += 1;
      continue;
    }
    const { data: inserted, error } = await supabase
      .from("articles")
      .insert({
        slug: a.slug,
        title: a.title,
        dek: a.dek,
        body: a.body,
        category_id: catBySlug.get(a.category) ?? null,
        title_id: a.titleSlug ? titleBySlug.get(a.titleSlug) ?? null : null,
        author_id: userId,
        status: "published",
        source: "manual",
        kind: a.kind ?? "standard",
        featured: a.featured ?? false,
        hero_image_url: img(a.slug),
        review_score: a.review?.score ?? null,
        review_verdict: a.review?.verdict ?? null,
        pros: a.review?.pros ?? null,
        cons: a.review?.cons ?? null,
        where_to_watch: a.review?.whereToWatch ?? null,
        reading_minutes: Math.max(1, Math.round(a.body.split(/\s+/).length / 200)),
        view_count: Math.floor(Math.random() * 5000),
        published_at: new Date(Date.now() - i * 86_400_000).toISOString(),
      })
      .select("id")
      .single();
    if (error) throw error;

    // Link collections.
    const links = (a.collections ?? [])
      .map((slug) => colBySlug.get(slug))
      .filter(Boolean)
      .map((collection_id) => ({ article_id: inserted!.id, collection_id }));
    if (links.length) await supabase.from("article_collections").insert(links);

    console.log(`   added: ${a.slug}`);
    i += 1;
  }

  console.log("\n✓ Seed complete.");
  console.log(`  Admin login → ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
}

main().catch((e) => {
  console.error("Seed failed:", e);
  process.exit(1);
});
