import { bearerUser, unauthorized } from "@/lib/api-auth";
import { createServerRecord } from "@/lib/server-admin";

// Native-app server creation (owner membership + default channels run server-side).
export async function POST(request: Request) {
  const user = await bearerUser(request);
  if (!user) return unauthorized();

  let body: {
    name?: string;
    description?: string;
    isPublic?: boolean;
    iconUrl?: string | null;
    template?: string;
    titleId?: string | null;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  if (!body.name?.trim()) return Response.json({ error: "Name is required." }, { status: 400 });

  const TEMPLATES = ["general", "watch_club", "review_crew", "title_fan"] as const;
  type T = (typeof TEMPLATES)[number];
  const template: T = (TEMPLATES as readonly string[]).includes(body.template ?? "")
    ? (body.template as T)
    : "general";
  const titleId = body.titleId || null;

  const { slug } = await createServerRecord(user.id, {
    name: body.name.trim(),
    description: body.description ?? "",
    isPublic: !!body.isPublic,
    iconUrl: body.iconUrl ?? null,
    template: template === "title_fan" && !titleId ? "general" : template,
    titleId,
  });
  return Response.json({ slug });
}
