// Usage is in docs/wp/wp115-progress.md. Never send editor cookies to the reader.
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { load } from "cheerio";
import { ConvexHttpClient } from "convex/browser";
import { matchesReaderHealth, readerTarget } from "../convex/editorial/readerTarget.ts";
import { scoresSchema } from "../lib/editorial/contracts/metadata.ts";
import { slugSchema } from "../lib/editorial/contracts/primitives.ts";

async function run() {
  const { values } = parseArgs({ options: {
    origin: { type: "string" }, backend: { type: "string" }, commit: { type: "string" },
    "require-rating-context": { type: "boolean" },
    card: { type: "string" }, slug: { type: "string" }, phase: { type: "string" }, hash: { type: "string" }, thumbnail: { type: "string" },
  } });
  assert(!values["require-rating-context"] || values.card, "--require-rating-context needs a reviewed --card expectation.");
  const slug = slugSchema.parse(values.slug);
  const released = values.phase === "released";
  assert(released || values.phase === "private", "Use --phase private or released.");
  assert(released ? /^[0-9a-f]{64}$/.test(values.hash ?? "") : !values.hash, "Only a released probe requires --hash.");
  assert(/^[0-9a-f]{40}$/.test(values.commit ?? ""), "Supply the full reader commit.");
  const site = new URL(values.origin);
  const local = site.protocol === "http:" && ["localhost", "127.0.0.1"].includes(site.hostname);
  assert(local || site.hostname.endsWith(".vercel.app"), "Supply a local or protected staging reader.");
  const backend = values.backend ?? "";
  assert(local ? /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(backend)
    : /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.convex\.cloud$/.test(backend), "Invalid staging backend.");
  const target = readerTarget({
    EDITORIAL_PUBLIC_SITE_URL: values.origin,
    CONVEX_CLOUD_URL: backend,
    EDITORIAL_STAGING_BACKEND_URL: local ? undefined : backend,
    EDITORIAL_STAGING_BYPASS_SECRET: local ? undefined : process.env.EDITORIAL_STAGING_BYPASS_SECRET,
  });
  const get = (path) => fetch(new URL(path, target.site), {
    headers: target.headers, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(30000),
  });
  const health = await get("/api/editorial/reader-health");
  assert.equal(health.status, 200, "Reader health unavailable.");
  const identity = await health.json();
  assert(matchesReaderHealth(identity, values.commit, target) && identity.backend === backend, "Reader commit, backend or protocol mismatch.");
  console.log("PASS reader identity");
  const path = "/ideas/" + slug;
  const detail = await get(path);
  assert.equal(detail.status, released ? 200 : 404, "Unexpected idea status.");
  const imagePath = `/image/og/idea/${slug}.png`;
  if (released) {
    const html = load(await detail.text());
    assert.equal(html("main[data-editorial-artifact-hash]").attr("data-editorial-artifact-hash"), values.hash, "Reader artifact mismatch.");
    const social = html('meta[property="og:image"]').attr("content");
    assert(social && social === html('meta[name="twitter:image"]').attr("content"), "Missing or inconsistent social thumbnail.");
    const image = new URL(social, site);
    assert([site.origin, "https://www.weekendmvp.app"].includes(image.origin) &&
      image.pathname === imagePath, "Unexpected social thumbnail.");
  } else await detail.body?.cancel();
  console.log("PASS anonymous detail");
  const client = new ConvexHttpClient(backend, {
    fetch: (url, init) => fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(30000) }),
  });
  const listing = await client.query("editorial/public:listing", {});
  assert.equal(listing.some(row => row.slug === slug && row.state === "released"), released, "Public listing mismatch.");
  const sitemap = await get("/sitemap.xml");
  assert.equal(sitemap.status, 200, "Sitemap unavailable.");
  const xml = load(await sitemap.text(), { xmlMode: true });
  assert(xml("urlset > url > loc").length > 0, "Expected a URL sitemap.");
  const indexed = xml("urlset > url > loc").toArray().some(el => new URL(xml(el).text()).pathname === path);
  assert.equal(indexed, released, "Sitemap visibility mismatch.");
  console.log("PASS public listing and sitemap");
  const art = await get(imagePath);
  assert.equal(art.status, released ? 200 : 404, "Unexpected generated image status.");
  if (released) {
    assert.equal(art.headers.get("content-type")?.split(";")[0], "image/png", "Expected PNG.");
    const bytes = Buffer.from(await art.arrayBuffer());
    const reviewed = await readFile(values.thumbnail ?? `public${imagePath}`);
    assert(bytes.equals(reviewed), "Staged thumbnail differs from the reviewed PNG.");
    const png = sharp(bytes);
    const metadata = await png.metadata();
    assert(metadata.format === "png" && metadata.width === 1200 && metadata.height === 630, "Expected a 1200 × 630 PNG.");
    await png.stats(); // Decode the pixel data as well as the header.
  } else {
    await art.body?.cancel();
    const fallback = await get(path + "/opengraph-image");
    assert.equal(fallback.status, 404, "Private dynamic thumbnail is visible.");
    await fallback.body?.cancel();
  }
  console.log("PASS generated social image");
  if (values.card) {
    const expected = JSON.parse(await readFile(values.card, "utf8"));
    assert.equal(expected.slug, slug, "Card expectation belongs to another idea.");
    assert(typeof expected.title === "string" && expected.title.trim(), "Missing approved card title.");
    const scores = scoresSchema.nullable().parse(expected.scores);
    const basis = expected.ratingContext;
    if (values["require-rating-context"] || basis !== undefined) {
      assert.equal(basis?.method, "editorial", "Supply the reviewed editorial rating context for this card.");
    }
    if (basis && scores) {
      assert.deepEqual(basis.ratings?.map(rating => rating.dimension), Object.keys(scores),
        "Supply all four reviewed dimensions in card order.");
      for (const rating of basis.ratings) {
        assert(typeof rating.rationale === "string" && rating.rationale.trim() &&
          Array.isArray(rating.sources) && rating.sources.length > 0 &&
          rating.sources.every(url => typeof url === "string" && /^https?:\/\//.test(url)),
          "Each rating needs its reviewed rationale and sources.");
      }
    } else if (basis) {
      assert(typeof basis.withheldReason === "string" && basis.withheldReason.trim(), "Supply the reviewed unscored reason.");
    }
    const token = process.env.EDITORIAL_STAGING_MEMBER_TOKEN;
    assert(token, "Checking the library card requires a staging member session.");
    client.setAuth(token);
    const result = await client.query("platform/ideas:library", { view: "all", search: expected.title, limit: 100 });
    const card = result.items.find(item => item.slug === slug);
    if (released) {
      assert(card && card.title === expected.title, "Missing approved member library card.");
      assert.equal(card.hasArt, true, "Member card would display the placeholder.");
      assert.deepEqual(card.scores, scores, "Member card scores differ from the reviewed revision.");
      if (basis) {
        const { releasedAt, ...servedContext } = card.ratingContext ?? {};
        assert.deepEqual(servedContext, basis, "Member card rating context differs from the reviewed revision.");
        const published = listing.find(row => row.slug === slug && row.state === "released");
        assert(Number.isFinite(releasedAt) && releasedAt === Date.parse(published.updatedAt),
          "Member card is missing the matching revision publication date.");
      }
    } else {
      assert(!card, "Private idea appeared in the member library.");
    }
    console.log("PASS signed-in member library card");
  }
}

run().catch(error => { console.error(error.message); process.exitCode = 1; });
