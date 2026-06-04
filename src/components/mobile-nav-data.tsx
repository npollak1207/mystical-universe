import { getCurrentProfile, isStaff } from "@/lib/dal";
import { MobileNav } from "@/components/mobile-nav";

/** Server wrapper: resolves auth state + profile for the mobile menu. */
export async function MobileNavData() {
  const profile = await getCurrentProfile();
  return (
    <MobileNav
      authed={Boolean(profile)}
      isStaff={profile ? isStaff(profile.role) : false}
      username={profile?.username ?? null}
      displayName={profile?.display_name ?? ""}
      avatarUrl={profile?.avatar_url ?? null}
    />
  );
}
