import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Bold-graphic section header: a violet colour-block bar, a heavy Archivo
 * title, and an optional right-aligned action ("View all →").
 */
export function SectionHeader({
  title,
  href,
  actionLabel = "View all →",
  action,
  className = "",
}: {
  title: ReactNode;
  href?: string;
  actionLabel?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`mb-5 mt-14 flex items-center gap-4 first:mt-0 ${className}`}>
      <span className="reel-accent" aria-hidden />
      <h2 className="section-title text-snow">{title}</h2>
      {action ? (
        <div className="ml-auto">{action}</div>
      ) : href ? (
        <Link
          href={href}
          className="ml-auto text-sm font-semibold text-muted transition hover:text-accent-bright"
        >
          {actionLabel}
        </Link>
      ) : null}
    </div>
  );
}
