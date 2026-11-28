/**
 * Dynamic OG image for idea pages (WP112-S2).
 *
 * Editorial (Pain Engine) ideas have no checked-in OG PNG and no manifest
 * art, so they used to fall back to the generic DEFAULT_OG. This route
 * renders a deterministic branded card from the idea's title, category and
 * the og accent carried in the publication metadata — no external image
 * API, no new paid dependency. Legacy ideas keep their static OG file
 * (ideaOgImage in the detail page prefers the checked-in PNG).
 *
 * A Route Handler (not the `opengraph-image.tsx` metadata convention):
 * the metadata route cannot set `runtime` when `cacheComponents` is on,
 * and this handler needs the Node.js runtime to read the Geist WOFF files
 * from @fontsource (satori needs real font data). Route Handlers default
 * to the Node.js runtime, so no `runtime` export is set here — with
 * `cacheComponents` enabled, setting `runtime` is rejected at build time.
 * The URL is the same — /ideas/<slug>/opengraph-image — and the detail
 * page and toPublicIdea point at it explicitly, so no automatic OG
 * detection is needed.
 */
import fs from "node:fs/promises";
import path from "node:path";

import { ImageResponse } from "next/og";
import { fetchQuery } from "convex/nextjs";

import { api } from "@/convex/_generated/api";
import { ACCENTS, pickTitleFontSize } from "@/lib/og/templates/idea.mjs";

async function loadFont(weight: 400 | 700): Promise<ArrayBuffer> {
  const file = path.join(
    process.cwd(),
    "node_modules",
    "@fontsource",
    "geist-sans",
    "files",
    `geist-sans-latin-${weight}-normal.woff`,
  );
  const buf = await fs.readFile(file);
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  let title = slug.replace(/-/g, " ");
  let category = "";
  let accent = "lime";
  try {
    const publication = await fetchQuery(api.editorial.public.bySlug, { slug });
    if (publication.state === "released") {
      title = publication.title;
      category = publication.metadata.category ?? "";
      const ogAccent = (publication.metadata.og as { accent?: string } | null)?.accent;
      if (typeof ogAccent === "string" && ogAccent in ACCENTS) accent = ogAccent;
    }
  } catch {
    // Fall back to the slug-derived card below; the route still returns a
    // branded image rather than failing the OG fetch.
  }
  const accentHex = (ACCENTS as Record<string, string>)[accent] ?? ACCENTS.lime;
  const titleSize = pickTitleFontSize(title);
  const [regular, bold] = await Promise.all([loadFont(400), loadFont(700)]);

  return new ImageResponse(
    (
      <div
        style={{
          width: 1200,
          height: 630,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#050505",
          color: "#FFFFFF",
          fontFamily: "Geist",
          padding: 64,
          position: "relative",
        }}
      >
        {/* Accent corner wash — a large soft circle, clipped by the frame. */}
        <div
          style={{
            position: "absolute",
            right: -180,
            top: -180,
            width: 480,
            height: 480,
            borderRadius: "50%",
            backgroundColor: accentHex,
            opacity: 0.16,
          }}
        />
        <div
          style={{
            position: "absolute",
            left: 0,
            bottom: 0,
            width: 1200,
            height: 8,
            backgroundColor: accentHex,
          }}
        />
        {/* Top row: wordmark + accent dot. */}
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 18,
              height: 18,
              borderRadius: "50%",
              backgroundColor: accentHex,
            }}
          />
          <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: 0.5 }}>WeekendMVP</div>
          <div style={{ fontSize: 22, color: "#8A8A8A", marginLeft: 8 }}>5-to-9 builders</div>
        </div>
        {/* Middle: category + title. */}
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          {category ? (
            <div
              style={{
                fontSize: 26,
                fontWeight: 700,
                letterSpacing: 4,
                textTransform: "uppercase",
                color: accentHex,
              }}
            >
              {category.replace(/-/g, " ")}
            </div>
          ) : null}
          <div
            style={{
              fontSize: titleSize,
              fontWeight: 700,
              lineHeight: 1.12,
              maxWidth: 1000,
            }}
          >
            {title}
          </div>
        </div>
        {/* Bottom row: the promise. */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 24, color: "#BDBDBD" }}>
          <span>A weekend-buildable idea</span>
          <span style={{ color: accentHex }}>·</span>
          <span>weekendmvp.app</span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Geist", data: regular, weight: 400, style: "normal" },
        { name: "Geist", data: bold, weight: 700, style: "normal" },
      ],
    },
  );
}
