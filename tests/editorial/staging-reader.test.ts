import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { promisify } from "node:util";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { expect, test } from "vitest";

test("staging CLI checks identity before fetching the idea, then distinguishes private and exact releases", async () => {
  const commit = "a".repeat(40);
  const hash = "b".repeat(64);
  const slug = "reader-fixture";
  const staticPath = `/image/og/idea/${slug}.png`;
  let socialPath = staticPath;
  const thumbnail = await sharp({ create: { width: 1200, height: 630, channels: 3, background: "black" } }).png().toBuffer();
  const dir = await mkdtemp(join(tmpdir(), "editorial-thumbnail-"));
  const file = join(dir, "reviewed.png");
  await writeFile(file, thumbnail);
  let released = false;
  let ideaRequests = 0;
  const server = createServer((request, response) => {
    switch (request.url) {
      case "/api/editorial/reader-health":
        response.end(JSON.stringify({ protocol: 1, commit, backend: origin }));
        return;
      case "/api/query":
        response.end(JSON.stringify({ status: "success", value: released ? [{ slug, state: "released" }] : [] }));
        return;
      case "/sitemap.xml":
        response.end(`<urlset><url><loc>${origin}/</loc></url>${released ? `<url><loc>${origin}/ideas/${slug}</loc></url>` : ""}</urlset>`);
        return;
      case `/ideas/${slug}`:
        ideaRequests++;
        response.statusCode = released ? 200 : 404;
        response.end(released ? `<meta property="og:image" content="${origin}${socialPath}"><meta name="twitter:image" content="${origin}${socialPath}"><main data-editorial-artifact-hash="${hash}"></main>` : "");
        return;
      case staticPath:
        if (released) {
          response.setHeader("content-type", "image/png");
          response.end(thumbnail);
          return;
        }
    }
    response.writeHead(404).end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const probe = (...args: string[]) => promisify(execFile)(process.execPath, [
    "--experimental-strip-types", "scripts/editorial-check-staging.mjs",
    "--slug", slug, "--origin", origin, "--backend", origin, "--thumbnail", file, ...args,
  ]);
  try {
    await expect(probe("--commit", "0".repeat(40), "--phase", "private")).rejects.toThrow(/identity|mismatch/);
    expect(ideaRequests).toBe(0);
    await probe("--commit", commit, "--phase", "private");
    released = true;
    await probe("--commit", commit, "--phase", "released", "--hash", hash);
    await expect(probe("--commit", commit, "--phase", "released", "--hash", "c".repeat(64))).rejects.toThrow(/artifact mismatch/);
    await writeFile(file, "different art");
    await expect(probe("--commit", commit, "--phase", "released", "--hash", hash)).rejects.toThrow(/differs from the reviewed PNG/);
    socialPath = `/ideas/${slug}/opengraph-image`;
    await expect(probe("--commit", commit, "--phase", "released", "--hash", hash)).rejects.toThrow(/Unexpected social thumbnail/);
  } finally {
    await rm(dir, { recursive: true });
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}, 30_000);
