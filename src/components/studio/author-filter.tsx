"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Admin-only dropdown to filter the dashboard by author. */
export function AuthorFilter({ staff }: { staff: { id: string; display_name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, startTransition] = useTransition();

  function onChange(value: string) {
    const sp = new URLSearchParams(params.toString());
    if (value) sp.set("author", value);
    else sp.delete("author");
    sp.delete("page");
    startTransition(() => router.replace(`${pathname}?${sp.toString()}`));
  }

  return (
    <select
      value={params.get("author") ?? ""}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Filter by author"
      className="rounded-full border border-line bg-panel2 px-4 py-1.5 text-sm text-snow focus:border-accent focus:outline-none"
    >
      <option value="">All authors</option>
      {staff.map((s) => (
        <option key={s.id} value={s.id}>
          {s.display_name}
        </option>
      ))}
    </select>
  );
}
