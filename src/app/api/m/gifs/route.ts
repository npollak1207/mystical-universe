import { bearerUser, unauthorized } from "@/lib/api-auth";
import { searchGifs, gifEnabled } from "@/lib/actions/gifs";

/** GIF search for the iOS composer (provider key stays server-side). */
export async function GET(request: Request) {
  if (!(await bearerUser(request))) return unauthorized();
  if (!(await gifEnabled())) return Response.json({ error: "GIFs not configured." }, { status: 503 });
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  return Response.json({ gifs: await searchGifs(q || "trending") });
}
