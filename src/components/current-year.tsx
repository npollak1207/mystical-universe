"use client";

import { useEffect, useState } from "react";

// Renders the current year on the client so the footer stays inside the
// static shell (reading the clock on the server would force dynamic rendering).
export function CurrentYear() {
  const [year, setYear] = useState<number | null>(null);
  useEffect(() => setYear(new Date().getFullYear()), []);
  return <>{year ?? ""}</>;
}
