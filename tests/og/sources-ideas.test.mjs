import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { writeFile } from 'node:fs/promises';
import { listIdeas, editorialItem, listEditorialItems } from '../../lib/og/sources/ideas.mjs';

const FIXTURE = join(
  dirname(fileURLToPath(import.meta.url)),
  'fixtures/manifest-fixture.json'
);

test('listIdeas returns one item per idea', async () => {
  const items = await listIdeas({ manifestPath: FIXTURE });
  assert.equal(items.length, 3);
});

test('listIdeas uses og.subject when present', async () => {
  const items = await listIdeas({ manifestPath: FIXTURE });
  const item = items.find((i) => i.slug === 'with-og');
  assert.equal(item.subject, 'A glowing terminal at 2am');
  assert.equal(item.accent, 'lavender');
});

test('listIdeas falls back to description when og.subject is missing', async () => {
  const items = await listIdeas({ manifestPath: FIXTURE });
  const item = items.find((i) => i.slug === 'no-og-has-description');
  assert.equal(item.subject, 'Falls back to this description.');
  assert.equal(item.accent, 'lime', 'defaults to lime when og.accent is absent');
});

test('listIdeas falls back to title when description is also missing', async () => {
  const items = await listIdeas({ manifestPath: FIXTURE });
  const item = items.find((i) => i.slug === 'no-og-no-description');
  assert.equal(item.subject, 'Bare Idea Title Only');
});

test('listIdeas sets surface and outputPath on every item', async () => {
  const items = await listIdeas({ manifestPath: FIXTURE });
  for (const item of items) {
    assert.equal(item.surface, 'idea');
    assert.equal(item.outputPath, `image/og/idea/${item.slug}.png`);
    assert.ok(item.title);
  }
});

// WP114 — editorial (Convex) ideas are not in the manifest, so the
// generator takes them from a JSON file via --editorial-file.
test('editorialItem builds a manifest-shaped item for an editorial slug', () => {
  const item = editorialItem({
    slug: 'product-show-alternatives-place',
    title: 'Alternatives to Google Products',
    subject: 'Product Show: a focused tool that removes one manual task, shown in use, no people, no legible text',
    accent: 'mint'
  });
  assert.equal(item.slug, 'product-show-alternatives-place');
  assert.equal(item.title, 'Alternatives to Google Products');
  assert.equal(item.subject, 'Product Show: a focused tool that removes one manual task, shown in use, no people, no legible text');
  assert.equal(item.accent, 'mint');
  assert.equal(item.surface, 'idea');
  assert.equal(item.outputPath, 'image/og/idea/product-show-alternatives-place.png');
});

test('editorialItem defaults the accent to lime and the subject to the title', () => {
  const item = editorialItem({ slug: 'x', title: 'X Title' });
  assert.equal(item.accent, 'lime');
  assert.equal(item.subject, 'X Title');
});

test('listEditorialItems reads a JSON array file into items', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'og-editorial-'));
  const filePath = join(dir, 'editorial-og.json');
  await writeFile(
    filePath,
    JSON.stringify([
      { slug: 'a', title: 'A', subject: 'Subject A', accent: 'mint' },
      { slug: 'b', title: 'B', subject: 'Subject B' }
    ])
  );
  const items = await listEditorialItems({ filePath });
  assert.equal(items.length, 2);
  assert.equal(items[0].outputPath, 'image/og/idea/a.png');
  assert.equal(items[0].accent, 'mint');
  assert.equal(items[1].accent, 'lime', 'defaults to lime when accent is absent');
});

test('listEditorialItems rejects a file that is not a JSON array', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'og-editorial-'));
  const filePath = join(dir, 'bad.json');
  await writeFile(filePath, JSON.stringify({ slug: 'a' }));
  await assert.rejects(listEditorialItems({ filePath }), /must be a JSON array/);
});
