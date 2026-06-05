import { bearerUser, isStaffRole, unauthorized } from "@/lib/api-auth";
import { CollectionRulesSchema } from "@/lib/collection-rules";
import { previewRules } from "@/lib/collection-preview";

// Native-app live preview: body is the rules object. Returns count + sample.
export async function POST(request: Request) {
  const user = await bearerUser(request);
  if (!user) return unauthorized();
  if (!isStaffRole(user.role)) return Response.json({ error: "Staff only." }, { status: 403 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ count: 0, sample: [] });
  }
  const parsed = CollectionRulesSchema.safeParse(body);
  const rules = parsed.success && parsed.data.conditions.length ? parsed.data : null;
  return Response.json(await previewRules(rules));
}
