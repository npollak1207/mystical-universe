"use client";

import { useEffect, useState } from "react";

/** Light/dark toggle. Persists to localStorage; the no-FOUC script in the
 *  root layout applies the saved choice before first paint. */
export function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggle() {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      /* ignore */
    }
    setDark(next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="flex h-8 w-8 items-center justify-center rounded-full border border-line text-ink-700 transition hover:border-grape/50 hover:text-grape"
    >
      {dark ? "☀" : "☾"}
    </button>
  );
}
