import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Round avatar: shows the user's uploaded image, or a gradient initial as a
 * fallback. Used across the header, profile pages, comments, and notifications.
 */
export function Avatar({
  name,
  src,
  size = 40,
  className,
}: {
  name: string;
  src?: string | null;
  size?: number;
  className?: string;
}) {
  const initial = (name?.charAt(0) ?? "?").toUpperCase();
  return (
    <span
      className={cn(
        "relative inline-flex flex-none items-center justify-center overflow-hidden rounded-full bg-accent/10 font-display font-semibold text-accent-bright",
        className,
      )}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
      aria-hidden={!name}
    >
      {src ? (
        <Image src={src} alt="" fill sizes={`${size}px`} className="object-cover" />
      ) : (
        initial
      )}
    </span>
  );
}
