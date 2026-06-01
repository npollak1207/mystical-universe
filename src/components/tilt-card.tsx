"use client";

import { useRef, type ReactNode } from "react";

/**
 * Poster tilt: a lightweight 3D parallax tilt driven by pointer position.
 * Sets `--tilt-rx`/`--tilt-ry` CSS vars consumed by the `.tilt` class. Skips
 * entirely when the user prefers reduced motion or on touch (no hover).
 */
export function TiltCard({
  children,
  max = 7,
  className,
}: {
  children: ReactNode;
  max?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  function onMove(e: React.MouseEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--tilt-ry", `${px * max}deg`);
    el.style.setProperty("--tilt-rx", `${-py * max}deg`);
  }

  function reset() {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--tilt-ry", "0deg");
    el.style.setProperty("--tilt-rx", "0deg");
  }

  return (
    <div
      ref={ref}
      onMouseMove={onMove}
      onMouseLeave={reset}
      className={`tilt ${className ?? ""}`}
    >
      {children}
    </div>
  );
}
