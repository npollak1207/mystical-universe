import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { MarqueeTicker } from "@/components/marquee-ticker";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <SiteHeader />
      <Suspense fallback={null}>
        <MarqueeTicker />
      </Suspense>
      <main id="main" className="flex-1">{children}</main>
      <SiteFooter />
    </>
  );
}
