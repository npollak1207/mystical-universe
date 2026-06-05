import { notFound, redirect } from "next/navigation";
import { requireProfile } from "@/lib/dal";
import { getServerBySlug, getServerChannels } from "@/lib/servers";

export const unstable_instant = false;

/** Land on a server → jump to its first text channel. */
export default async function ServerPage({ params }: { params: Promise<{ slug: string }> }) {
  await requireProfile();
  const { slug } = await params;
  const server = await getServerBySlug(slug);
  if (!server) notFound();

  const channels = await getServerChannels(server.id);
  const firstText = channels.find((c) => c.kind === "text") ?? channels[0];
  if (firstText) redirect(`/servers/${slug}/${firstText.id}`);

  // No channels yet — send back to the hub.
  redirect("/servers");
}
