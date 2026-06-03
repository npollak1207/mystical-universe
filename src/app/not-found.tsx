import Link from "next/link";
import { Film } from "@/components/icons";

export default function NotFound() {
  return (
    <div className="spotlight flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <Film className="h-12 w-12 text-accent" />
      <h1 className="mt-4 font-display text-3xl font-bold text-snow">Page not found</h1>
      <p className="mt-2 max-w-md text-muted">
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
