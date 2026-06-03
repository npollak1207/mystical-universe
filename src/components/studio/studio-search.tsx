"use client";

import { useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Debounced search box that pushes `?q=` to the URL without a full reload. */
export function StudioSearch({ placeholder = "Search titles…" }: { placeholder?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [value, setValue] = useState(params.get("q") ?? "");
  const [, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function onChange(next: string) {
    setValue(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const sp = new URLSearchParams(params.toString());
      if (next.trim()) sp.set("q", next.trim());
      else sp.delete("q");
      sp.delete("page"); // new search → back to page 1
      startTransition(() => router.replace(`${pathname}?${sp.toString()}`));
    }, 300);
  }

  return (
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full rounded-full border border-line bg-panel2 px-4 py-1.5 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none sm:w-64"
    />
  );
}
