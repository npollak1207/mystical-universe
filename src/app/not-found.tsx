import Link from "next/link";

export default function NotFound() {
  return (
    <div className="spotlight flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <p className="text-5xl">🎬</p>
      <h1 className="mt-4 font-display text-3xl font-bold text-ink">Page not found</h1>
      <p className="mt-2 max-w-md text-ink-400">
        We couldn’t find the page you were looking for. Let’s get you back to the good stuff.
      </p>
      <Link
        href="/"
        className="btn-neon mt-6 px-5 py-2.5 text-sm font-semibold"
      >
        Return home
      </Link>
    </div>
  );
}
