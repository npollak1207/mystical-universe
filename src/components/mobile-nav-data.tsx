import { getCategories } from "@/lib/queries";
import { getCurrentProfile, isStaff } from "@/lib/dal";
import { MobileNav } from "@/components/mobile-nav";

/** Server wrapper: resolves categories + auth state for the mobile menu. */
export async function MobileNavData() {
  const [categories, profile] = await Promise.all([getCategories(), getCurrentProfile()]);
  return (
    <MobileNav
      categories={categories.map((c) => ({ slug: c.slug, name: c.name }))}
      authed={Boolean(profile)}
      isStaff={profile ? isStaff(profile.role) : false}
    />
  );
}
