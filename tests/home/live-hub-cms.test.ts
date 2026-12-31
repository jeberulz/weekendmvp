// @vitest-environment jsdom

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";
import LiveHub, { generateMetadata } from "@/app/(marketing)/live/page";
import * as liveHubReader from "@/lib/landing/read-live-hub";
import { readLiveHub, validateLiveHub } from "@/lib/landing/read-live-hub";
import { withPublishedLanding } from "./fixtures/published-landing";
import { liveHubText } from "@/lib/landing/live-hub-schedule";
import { BUILD_ALONG, FREE_WEBINAR, NEXT_BUILD_ALONG } from "@/lib/live/config";
import published from "./fixtures/wp104-live-hub/published-ended.json";

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/fonts", () => ({
  newsreaderEditorial: { variable: "newsreader-test" },
}));
const runtime = vi.hoisted(() => ({ now: 0, soldOut: false }));
vi.mock("@/lib/live/now", () => ({ readLiveClockMs: () => runtime.now }));
vi.mock("@/lib/live/seats-server", () => ({
  loadSeatsInfo: async () => ({
    total: 20,
    sold: 2,
    left: 18,
    soldOut: runtime.soldOut,
  }),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  runtime.soldOut = false;
});

async function render(now: number) {
  runtime.now = now;
  return inspect(renderToStaticMarkup(await LiveHub()));
}

function inspect(html: string) {
  const document = new DOMParser().parseFromString(html, "text/html");
  const main = document.querySelector("main");
  if (!main) throw new Error("Live hub body missing");
  const text = (node: Element) => node.textContent.replace(/\s+/g, " ").trim();
  return {
    sections: Array.from(main.children, (node) => ({
      tag: node.tagName,
      text: text(node),
      links: Array.from(node.querySelectorAll("a"), (link) => [
        link.getAttribute("href"),
        text(link),
      ]),
    })),
    jsonLd: Array.from(
      document.querySelectorAll('script[type="application/ld+json"]'),
      (script) => script.textContent,
    ),
  };
}

test("keeps the frozen replay, audience and host sections while expiring the campaign actions", async () => {
  await withPublishedLanding(
    readLiveHub,
    (copy) => vi.spyOn(liveHubReader, "readLiveHub").mockResolvedValue(copy),
    async () => {
      const { sections } = await render(BUILD_ALONG.endAt);
      expect(sections.slice(3, 6)).toEqual(published.sections.slice(3, 6));
      expect(sections[1].text).toContain("5 Dec 2026");
      expect(sections[0].text).not.toContain("Save my free seat");
      expect(sections.at(-1)?.links[0][0]).toBe("/newsletter");
    },
  );
});

test("between events both invitations, archive, FAQ and metadata agree", async () => {
  vi.stubEnv("NEXT_PUBLIC_LIVE_YOUTUBE_REPLAY_URL", "");
  const current = await readLiveHub();
  const view = await render(NEXT_BUILD_ALONG.endAt);
  const text = view.sections.map((s) => s.text).join(" ");
  expect(text).not.toMatch(
    /5 Dec|14 Nov|Save my free seat|See the build-along|Nothing here yet|\{[a-zA-Z]+\}/,
  );
  expect(view.sections[0].text).toContain(current.hero.intro);
  expect(view.sections[0].text).toContain("New dates coming soon");
  for (const section of [view.sections[0], view.sections.at(-1)!]) {
    expect(section.links.map((link) => link[0])).toEqual([
      "/newsletter",
      "/starter-kit",
    ]);
    expect(section.text).toContain("Two emails a day");
  }
  expect(view.sections[1].text).toContain("HydroTrail");
  expect(view.sections[1].text).toContain("Public replay pending");
  expect(view.sections[1].links[0][0]).toBe("/live/48-hours");
  expect(text).toContain("free account");
  expect(view.jsonLd).toEqual([]);
  const metadata = await generateMetadata();
  expect(metadata.alternates).toEqual({ canonical: "/live" });
  expect(metadata.description).toBe(liveHubText(current.seoDescription));
  expect(metadata.description).not.toMatch(/31 Oct|14 Nov|5 Dec/);
  expect(metadata.openGraph?.description).toBe(metadata.description);
  expect(metadata.twitter?.description).toBe(metadata.description);
});

test("registration, live viewing and replays require matching destinations", async () => {
  vi.stubEnv("NEXT_PUBLIC_LIVE_LUMA_URL", "");
  const before = FREE_WEBINAR.startAt - 1;
  expect((await render(before)).sections[0].text).not.toContain(
    "Save my free seat",
  );
  vi.stubEnv("NEXT_PUBLIC_LIVE_LUMA_URL", "https://lu.ma/fixture");
  const open = await render(before);
  expect(open.sections[0].links[0]).toEqual([
    "/live/48-hours",
    "Save my free seat→",
  ]);
  expect(open.sections.at(-1)?.links).toEqual(open.sections[0].links);
  expect(open.sections.some((s) => s.text.includes("Past builds"))).toBe(false);
  const watch = "https://www.youtube.com/watch?v=fixtureLive";
  vi.stubEnv("NEXT_PUBLIC_LIVE_YOUTUBE_URL", watch);
  const live = await render(FREE_WEBINAR.startAt);
  expect(live.sections[0].links[0][0]).toBe(watch);
  vi.stubEnv("NEXT_PUBLIC_LIVE_YOUTUBE_REPLAY_URL", watch);
  const privateWindow = await render(FREE_WEBINAR.endAt);
  expect(
    privateWindow.sections.some((s) => s.text.includes("Check your email")),
  ).toBe(true);
  expect(
    privateWindow.sections
      .flatMap((s) => s.links)
      .some(([href]) => href === watch),
  ).toBe(false);
  expect(
    (await render(FREE_WEBINAR.replayEndsAt)).sections
      .flatMap((s) => s.links)
      .some(([href]) => href === watch),
  ).toBe(true);
});

test("paid invitations follow inventory and stop at the end of the workshop", async () => {
  const during = await render(BUILD_ALONG.startAt);
  expect(during.sections[0].links[0][0]).toBe("/live/build-along");
  runtime.soldOut = true;
  const sold = await render(BUILD_ALONG.startAt - 1);
  expect(sold.sections[1].text).toContain("Sold out");
  expect(sold.sections[0].links[0][0]).toBe("/newsletter");
  const announced = await render(BUILD_ALONG.endAt);
  expect(announced.sections[1].text).toContain("Date announced");
  expect(
    announced.sections
      .flatMap((s) => s.links)
      .some(([href]) => href === "/live/build-along"),
  ).toBe(false);
});

test("requires the local time and next-session tokens after editorial changes", async () => {
  const copy = await readLiveHub();
  const sections = [...copy.sections].reverse();
  expect(validateLiveHub({ ...copy, sections }).sections).toEqual(sections);
  const withoutToken = sections.map((section) =>
    section.discriminant === "faq"
      ? {
          ...section,
          value: {
            ...section.value,
            items: section.value.items.map((item) =>
              item.discriminant === "nextSession"
                ? { ...item, value: { ...item.value, answer: "Soon." } }
                : item,
            ),
          },
        }
      : section,
  );
  expect(() => validateLiveHub({ ...copy, sections: withoutToken })).toThrow(
    "{nextBuildAlongLabel}",
  );
});
