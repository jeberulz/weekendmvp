// Node 22: node --experimental-strip-types scripts/prepare-workshop-art.mjs [source-directory]
// Optional text-free PNGs replace only the matching web masters. Regenerate
// the share cards and inline mail parts from the checked-in WebPs every time.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { Q1_SESSIONS } from '../lib/live/q1.ts';
import { compose } from '../lib/og/compose.mjs';

const source = process.argv[2];
const folder = 'public/image/workshops';
const mail = {};
await mkdir(folder, { recursive: true });
for (const { id, title, accent } of Q1_SESSIONS) {
  const original = source && join(source, id + '.png');
  const master = join(folder, id + '.webp');
  if (original && existsSync(original)) {
    await sharp(original)
      .resize(1200, 800)
      .webp({ quality: 87 })
      .toFile(master);
  }
  const bgBuffer = await readFile(master);
  const card = await compose({ surface: 'workshop', bgBuffer, title, accent });
  await writeFile(join(folder, id + '-share.jpg'), card);
  const inline = await sharp(bgBuffer)
    .resize(480, 320)
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer();
  mail[id] = inline.toString('base64');
}
await writeFile(
  'convex/live/workshop-images.json',
  JSON.stringify(mail, null, 2) + '\n'
);
