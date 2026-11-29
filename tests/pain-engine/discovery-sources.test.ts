import { expect, it } from "vitest";
import { githubIssuesListener, PHASE1_LISTENERS } from "../../lib/pain-engine/listeners";
import type { FetchOptions } from "../../lib/pain-engine/types";

it("keeps Reddit out of recurring discovery", () => {
  expect(PHASE1_LISTENERS.map((listener) => listener.source)).not.toContain("reddit");
});

it("searches only public issues without using ambient GitHub credentials", async () => {
  const requests: { url: string; options?: FetchOptions }[] = [];
  await githubIssuesListener.listen({
    env: { NODE_ENV: "test", GITHUB_TOKEN: "test-only-token" },
    log: () => {},
    fetchText: async () => { throw new Error("unexpected text fetch"); },
    fetchJson: async <T>(url: string, options?: FetchOptions) => {
      requests.push({ url, options });
      return { items: [] } as T;
    },
  });

  expect(requests).toHaveLength(1);
  const { url, options } = requests[0];
  expect(new URL(url).searchParams.get("q")?.split(" ")).toContain("is:public");
  expect(new Headers(options?.headers).has("authorization")).toBe(false);
});
