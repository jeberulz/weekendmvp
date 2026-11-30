import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";

import {
  featuredResource,
  resourcePath,
  resources,
} from "../../content/resources/catalog.ts";
import { resourceCollectionKeys } from "../../content/resources/taxonomy.ts";

test("resource cards and the featured workflow use distinct first-party destinations", () => {
  const paths = resources.map(resourcePath);
  assert.equal(new Set(paths).size, resources.length);
  assert.ok(paths.includes(resourcePath(featuredResource)));

  for (const collection of resourceCollectionKeys) {
    assert.ok(resources.some((resource) => resource.collection === collection));
  }
  for (const resource of resources) {
    assert.match(resource.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    if ("canonicalPath" in resource) {
      assert.equal(resource.collection, "guides");
      const file = resource.canonicalPath.startsWith("/articles/")
        ? `../../content${resource.canonicalPath}.mdx`
        : `../../app/(marketing)${resource.canonicalPath}/page.tsx`;
      assert.ok(existsSync(new URL(file, import.meta.url)), resource.canonicalPath);
    } else {
      assert.equal(resourcePath(resource), `/resources/${resource.collection}/${resource.slug}`);
      assert.ok(resource.steps.length > 0);
      assert.ok(resource.example.trim());
      assert.ok(resource.sources.length > 0);
      for (const source of resource.sources) {
        if ("url" in source) assert.equal(new URL(source.url).protocol, "https:");
        else assert.ok(source.reference.trim());
      }
    }
  }
});
