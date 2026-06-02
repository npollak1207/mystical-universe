import Link from "next/link";
import Image from "next/image";

// Auth screens are dynamic (cookie-aware) — exempt from instant-nav validation.
export const unstable_instant = false;

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="spotlight flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <Link href="/" className="mb-8 flex items-center gap-2.5">
        <Image
          src="/logo.jpg"
          alt=""
          width={40}
          height={40}
          className="h-10 w-10 rounded-xl object-cover ring-1 ring-line"
        />
        <span className="font-display text-xl font-bold text-snow">
          The Mystical <span className="brand-text">Universe</span>
        </span>
      </Link>
      <div className="w-full max-w-md rounded-3xl border border-line bg-panel p-8 shadow-[0_24px_60px_-24px_rgba(109,60,245,0.25)]">
        {children}
      </div>
    </div>
  );
}
