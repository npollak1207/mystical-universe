import { bearerUser, unauthorized } from "@/lib/api-auth";
import { createServerRecord } from "@/lib/server-admin";

// Native-app server creation (owner membership + default channels run server-side).
export async function POST(request: Request) {
  const user = await bearerUser(request);
  if (!user) return unauthorized();

  let body: { name?: string; description?: string; isPublic?: boolean };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  if (!body.name?.trim()) return Response.json({ error: "Name is required." }, { status: 400 });

  const { slug } = await createServerRecord(user.id, {
    name: body.name.trim(),
    description: body.description ?? "",
    isPublic: !!body.isPublic,
  });
  return Response.json({ slug });
}
