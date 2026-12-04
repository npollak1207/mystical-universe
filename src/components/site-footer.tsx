import Link from "next/link";
import Image from "next/image";
import { CurrentYear } from "@/components/current-year";
import { NewsletterSignup } from "@/components/newsletter-signup";
import { YOUTUBE_URL } from "@/lib/site";

const COLUMNS = [
  {
    heading: "Explore",
    links: [
      { href: "/watch", label: "Watch" },
      { href: "/search", label: "Reviews" },
      { href: "/titles", label: "Titles" },
      { href: "/collections", label: "Collections" },
      { href: "/tags", label: "Topics" },
    ],
  },
  {
    heading: "Channel",
    links: [
      { href: YOUTUBE_URL, label: "YouTube", external: true },
      { href: "/watch", label: "Latest videos" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line bg-night">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1.3fr]">
        <div>
          <div className="flex items-center gap-2.5">
            <Image
              src="/logo.jpg"
              alt=""
              width={34}
              height={34}
              className="h-[34px] w-[34px] rounded-lg object-cover ring-1 ring-line"
            />
            <p className="font-display text-lg font-extrabold text-snow">
              The Mystical <span className="text-accent">Universe</span>
            </p>
          </div>
          <p className="mt-4 max-w-xs text-sm text-muted">
            Movies, TV, and everything worth watching — reviewed, ranked, and explained.
          </p>
        </div>

        {COLUMNS.map((col) => (
          <div key={col.heading}>
            <h6 className="mb-3 font-display text-[0.74rem] font-extrabold uppercase tracking-[0.1em] text-snow">
              {col.heading}
            </h6>
            <ul className="space-y-1.5">
              {col.links.map((link) => (
                <li key={link.label}>
                  {"external" in link && link.external ? (
                    <a
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-muted transition hover:text-accent-bright"
                    >
                      {link.label}
                    </a>
                  ) : (
                    <Link href={link.href} className="text-sm text-muted transition hover:text-accent-bright">
                      {link.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}

        <div>
          <h6 className="mb-3 font-display text-[0.74rem] font-extrabold uppercase tracking-[0.1em] text-snow">
            Stay in the loop
          </h6>
          <NewsletterSignup />
        </div>
      </div>
      <div className="border-t border-line py-5 text-center text-xs text-muted">
        © <CurrentYear /> The Mystical Universe · Built for people who love the screen.
        {" · "}Website by <a href="https://sunstatedevworks.com" className="transition hover:text-accent-bright">Sunstate DevWorks</a>
      </div>
    </footer>
  );
}
