import type { Profile, ProfileStats, UserRole } from "@/lib/database.types";

export type Badge = { label: string; color: string; title: string };

const ROLE_BADGE: Partial<Record<UserRole, Badge>> = {
  admin: { label: "Admin", color: "var(--color-accent)", title: "Site administrator" },
  author: { label: "Writer", color: "var(--color-accent-bright)", title: "Published author" },
};

/** Derive a small set of display badges from a profile + its stats. */
export function badgesFor(profile: Profile, stats: ProfileStats): Badge[] {
  const out: Badge[] = [];
  const role = ROLE_BADGE[profile.role];
  if (role) out.push(role);

  // Spotlight tiers.
  if (profile.spotlight >= 500)
    out.push({ label: "Legend", color: "var(--color-gold)", title: "500+ spotlight" });
  else if (profile.spotlight >= 100)
    out.push({ label: "Regular", color: "var(--color-accent)", title: "100+ spotlight" });

  if (stats.followers >= 50)
    out.push({ label: "Popular", color: "var(--color-accent-bright)", title: "50+ followers" });

  if (stats.comments >= 50)
    out.push({ label: "Conversationalist", color: "var(--color-accent)", title: "50+ comments" });

  return out;
}
