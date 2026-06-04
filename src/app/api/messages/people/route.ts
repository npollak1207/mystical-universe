import { searchProfiles } from "@/lib/social";
import { getCurrentProfile } from "@/lib/dal";

/** People search for the "New message" picker. Excludes the current user. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q") ?? "";
  const [people, me] = await Promise.all([searchProfiles(q, 10), getCurrentProfile()]);
  return Response.json({ people: people.filter((p) => p.id !== me?.id) });
}
