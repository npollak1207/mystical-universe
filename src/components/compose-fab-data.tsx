import { getCurrentProfile } from "@/lib/dal";
import { getTitles } from "@/lib/queries";
import { ComposeFab } from "@/components/compose-fab";

/** Server wrapper: mounts the compose FAB only for signed-in users. */
export async function ComposeFabData() {
  const profile = await getCurrentProfile();
  if (!profile) return null;
  const titles = await getTitles();
  return <ComposeFab titles={titles.map((t) => ({ id: t.id, name: t.name }))} />;
}
