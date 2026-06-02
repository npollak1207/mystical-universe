import type { ReactNode, CSSProperties } from "react";

/**
 * Small uppercase label (category / kind / tag). Defaults to the violet
 * accent, but accepts a custom colour for category accents.
 */
export function Chip({
  children,
  color,
  className = "",
}: {
  children: ReactNode;
  color?: string | null;
  className?: string;
}) {
  const style: CSSProperties | undefined = color
    ? { color, backgroundColor: `${color}26`, borderColor: `${color}40` }
    : undefined;
  return (
    <span
      style={style}
      className={
        "inline-block rounded-md border border-transparent bg-[color:var(--color-accent-soft)] px-2 py-0.5 font-display text-[0.6rem] font-bold uppercase tracking-[0.1em] text-accent-bright " +
        className
      }
    >
      {children}
    </span>
  );
}
