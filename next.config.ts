import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  allowedDevOrigins: ["127.0.0.1"],
  experimental: {
    agentUpgrade: "security",
  },
  // Own trailing-slash 308s in middleware so apex+slash collapses to www
  // clean in one hop (WP13). Without this, Next emits a same-host relative
  // slash redirect before our apex→www logic can run.
  skipTrailingSlashRedirect: true,
  outputFileTracingExcludes: {
    // Sitemap imports hub definitions for their slugs. Only the rendering
    // routes use their editorial card artwork.
    "/sitemap.xml": ["./public/image/og/idea/*.png"],
  },
  outputFileTracingIncludes: {
    // The homepage reads idea MDX + the manifest when its hourly cache
    // regenerates (WP42 weekly picks), so trace them into the `/` function.
    "/": ["./content/ideas/**/*.mdx", "./ideas/manifest.json"],
    // The dashboard layout reads the same cache for the library total, and
    // Home shows the same weekly pick and newest ideas (WP44-S3).
    "/dashboard": ["./content/ideas/**/*.mdx", "./ideas/manifest.json"],
    "/dashboard/**": ["./content/ideas/**/*.mdx", "./ideas/manifest.json"],
    // Weekend plans read an idea's prompts from its MDX (WP44-S9).
    "/api/ideas/prompts": ["./content/ideas/**/*.mdx"],
    // Prompt packs are built from the same MDX (WP44-S11).
    "/api/ideas/prompt-pack": ["./content/ideas/**/*.mdx"],
    "/links": ["./content/social/reels/campaigns/**/calendar.csv"],
    // sitemap.xml enumerates MDX at request time, so the content dirs must be
    // traced into its function bundle or it emits hub pages only.
    "/sitemap.xml": [
      "./content/ideas/**/*.mdx",
      "./content/articles/**/*.mdx",
      "./content/newsletter-pages/**/*.mdx",
      // Idea publish dates for lastmod (MDX idea files omit publishedAt).
      "./ideas/manifest.json",
    ],
  },
  turbopack: {
    root: __dirname,
  },

  // No fallback rewrite. The cutover-era legacy host is gone
  // (DEPLOYMENT_NOT_FOUND); proxying unknown paths there burned crawl budget
  // on a dead deployment. Unowned paths now hit the App Router not-found
  // page instead.

  /**
   * WP27-S4. A generated preview is a private, expiring artifact.
   *
   * Matched on the path rather than set inside the page so the *same*
   * headers apply to the 404 a malformed, unknown, or expired token
   * produces. Setting them only on a successful render would make
   * `Cache-Control` itself the enumeration oracle that the route's single
   * `notFound()` path exists to close.
   *
   * `no-store` is the point: a shared cache or CDN holding a preview would
   * serve one visitor's private artifact to another. `no-referrer` keeps the
   * capability token, which lives in the path, out of the `Referer` of any
   * cross-origin request the page might ever make.
   */
  async headers() {
    return [
      {
        source: "/live/my-workshops",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        // Every idea request passes the live Convex visibility gate. A CDN
        // must not replay a pre-removal HTML/RSC response after takedown.
        source: "/ideas/:slug",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        source: "/build/:slug",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        source: "/image/og/idea/:slug.png",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        source: "/preview/:token",
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          {
            key: "X-Robots-Tag",
            value:
              "noindex, nofollow, noarchive, nocache, nosnippet, noimageindex",
          },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      // Email deep-link redirectors — keep out of the index (P1 GSC note).
      {
        source: "/ideas/today",
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow",
          },
        ],
      },
      {
        source: "/api/ideas-today",
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow",
          },
        ],
      },
    ];
  },

  async redirects() {
    return [
      // Path cleaning (.html / trailing slash) + apex→www live in
      // middleware.ts so dirty URLs resolve in a single 308 (WP13).
      // /image/og/* stays under public/image/og/ — no redirect needed.

      // Legacy /api/ideas-today rewrite target — redirect to the new public URL
      {
        source: "/api/ideas-today",
        destination: "/ideas/today",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
