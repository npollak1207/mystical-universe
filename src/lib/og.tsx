import "server-only";

import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { SITE_NAME, BRAND } from "@/lib/site";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_CONTENT_TYPE = "image/png";

const BRAND_GRADIENT = `linear-gradient(90deg, ${BRAND.cyan} 0%, ${BRAND.grape} 34%, ${BRAND.magenta} 67%, ${BRAND.gold} 100%)`;

/**
 * Shared 1200×630 social card for the site default and per-article OG images:
 * a dark-navy field with the neon brand gradient, the logo, an eyebrow, and a
 * large title. Used by the `opengraph-image` route handlers.
 */
export async function renderOgImage({
  title,
  eyebrow,
  accent = BRAND.grape,
}: {
  title: string;
  eyebrow: string;
  accent?: string;
}) {
  const [bold, medium, logo] = await Promise.all([
    readFile(join(process.cwd(), "assets/SpaceGrotesk-Bold.ttf")),
    readFile(join(process.cwd(), "assets/SpaceGrotesk-Medium.ttf")),
    readFile(join(process.cwd(), "public/icon-512.png")),
  ]);
  const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: BRAND.ink,
          padding: "72px 80px",
          fontFamily: "Space Grotesk",
          position: "relative",
        }}
      >
        {/* Glow accents echoing the logo */}
        <div
          style={{
            position: "absolute",
            top: -160,
            right: -120,
            width: 520,
            height: 520,
            borderRadius: 9999,
            background: accent,
            opacity: 0.28,
            filter: "blur(40px)",
            display: "flex",
          }}
        />

        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logoSrc} width={84} height={84} style={{ borderRadius: 18 }} alt="" />
          <div style={{ display: "flex", fontSize: 30, fontWeight: 500, color: "#cdd0e8" }}>
            {SITE_NAME}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div
            style={{
              display: "flex",
              alignSelf: "flex-start",
              fontSize: 26,
              fontWeight: 700,
              letterSpacing: 2,
              textTransform: "uppercase",
              color: "#fff",
              background: accent,
              padding: "8px 20px",
              borderRadius: 9999,
            }}
          >
            {eyebrow}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: title.length > 80 ? 58 : 72,
              fontWeight: 700,
              lineHeight: 1.08,
              color: "#ffffff",
              maxWidth: 1040,
            }}
          >
            {title}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            height: 12,
            width: "100%",
            borderRadius: 9999,
            background: BRAND_GRADIENT,
          }}
        />
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: "Space Grotesk", data: bold, weight: 700, style: "normal" },
        { name: "Space Grotesk", data: medium, weight: 500, style: "normal" },
      ],
    },
  );
}
