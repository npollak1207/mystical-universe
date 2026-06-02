import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Panel surface with the standard hover lift + violet edge. Renders as a
 * link when `href` is provided, otherwise a plain container.
 */
export function Card({
  children,
  href,
  className = "",
}: {
  children: ReactNode;
  href?: string;
  className?: string;
}) {
  const cls = `card block overflow-hidden ${className}`;
  if (href) {
    return (
      <Link href={href} className={cls}>
        {children}
      </Link>
    );
  }
  return <div className={cls}>{children}</div>;
}
