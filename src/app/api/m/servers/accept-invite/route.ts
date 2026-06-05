import { bearerUser, unauthorized } from "@/lib/api-auth";
import { acceptInviteRecord } from "@/lib/server-admin";

// Native-app invite redemption (validated + applied server-side).
export async function POST(request: Request) {
  const user = await bearerUser(request);
  if (!user) return unauthorized();

  let body: { code?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  const code = (body.code ?? "").trim();
  if (!code) return Response.json({ error: "Code required." }, { status: 400 });

  const result = await acceptInviteRecord(user.id, code);
  if ("error" in result) return Response.json({ error: result.error }, { status: 400 });
  return Response.json({ slug: result.slug });
}
