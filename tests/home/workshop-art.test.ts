import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { expect, test } from "vitest";
import illustrations from "@/convex/live/workshop-images.json";
import { Q1_SESSIONS } from "@/lib/live/q1";
import { workshopArt } from "@/lib/live/workshop-links";

test.each(Q1_SESSIONS)(
  "workshop $id has web, share and matching mail art",
  async ({ id }) => {
    const { illustration, share } = workshopArt(id);
    const web = await readFile("public" + illustration);
    expect(await sharp(web).metadata()).toMatchObject({
      format: "webp",
      width: 1200,
      height: 800,
    });
    expect(await sharp("public" + share).metadata()).toMatchObject({
      format: "jpeg",
      width: 1200,
      height: 630,
    });
    const mail = Buffer.from(
      illustrations[id as keyof typeof illustrations],
      "base64",
    );
    expect(await sharp(mail).metadata()).toMatchObject({
      format: "jpeg",
      width: 480,
      height: 320,
    });
    // Decode both masters before sampling so JPEG decoder shortcuts don't
    // introduce extra differences in the dense ink patterns.
    const sample = (source: Buffer) =>
      sharp(source)
        .resize(24, 16, { fastShrinkOnLoad: false })
        .greyscale()
        .raw()
        .toBuffer();
    const [a, b] = await Promise.all([sample(web), sample(mail)]);
    const meanError =
      a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
    expect(meanError).toBeLessThan(5);
  },
);
