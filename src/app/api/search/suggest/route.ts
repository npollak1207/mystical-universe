import { getSearchSuggestions } from "@/lib/social";

/**
 * Typeahead endpoint for the search bar. Reads `?q=` at request time (so it's
 * always dynamic) and returns a small grouped set of articles/people/posts.
 */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q") ?? "";
  const suggestions = await getSearchSuggestions(q);
  return Response.json(suggestions);
}
