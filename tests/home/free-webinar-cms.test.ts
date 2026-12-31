// @vitest-environment jsdom

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import FreeWebinarPage, { generateMetadata } from "@/app/(marketing)/live/48-hours/page";
import { workshopHref } from "@/lib/live/workshop-links";
import { freeFaqItemsVisible, freeWebinarText } from "@/app/(marketing)/live/48-hours/free-data";
import * as freeWebinarReader from "@/lib/landing/read-free-webinar";
import { readFreeWebinar, validateFreeWebinar } from "@/lib/landing/read-free-webinar";
import { withPublishedLanding } from "./fixtures/published-landing";
import { FREE_WEBINAR, LIVE_ASSETS } from "@/lib/live/config";
import ended from "./fixtures/wp104-free-webinar/ended.json";
import open from "./fixtures/wp104-free-webinar/pre-sale.json";
import live from "./fixtures/wp104-free-webinar/webinar-live.json";
import replay from "./fixtures/wp104-free-webinar/replay-early-bird.json";
import configuredEnded from "./fixtures/wp104-free-webinar/configured-ended.json";
import configuredOpen from "./fixtures/wp104-free-webinar/configured-pre-sale.json";
import configuredLive from "./fixtures/wp104-free-webinar/configured-webinar-live.json";
import configuredReplay from "./fixtures/wp104-free-webinar/configured-replay-early-bird.json";

const runtime = vi.hoisted(() => ({ clock: 0 }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/fonts", () => ({ newsreaderEditorial: { variable: "newsreader-test" } }));
vi.mock("@/lib/live/now", () => ({ readLiveClockMs: () => runtime.clock }));

function inspect(html: string) {
  const document = new DOMParser().parseFromString(html, "text/html");
  const main = document.querySelector("main:has(h1)");
  if (!main) throw new Error("Free webinar body missing");
  const text = (node: Element) => node.textContent.replace(/\s+/g, " ").trim();
  return {
    sections: Array.from(main.children, (node) => ({
      tag: node.tagName, id: node.id, text: text(node),
      links: Array.from(node.querySelectorAll("a"), (link) => [link.getAttribute("href"), text(link)]),
    })),
    jsonLd: Array.from(document.querySelectorAll('script[type="application/ld+json"]'), (script) => script.textContent),
  };
}

const cases = [
  ["ended", "2026-11-27T12:00:00Z", ended, configuredEnded],
  ["open", "2026-10-30T12:00:00Z", open, configuredOpen],
  ["live", "2026-10-31T16:30:00Z", live, configuredLive],
  ["replay", "2026-11-02T12:00:00Z", replay, configuredReplay],
] as const;

describe.each(cases)("free webinar %s", (_name, clock, fallback, configured) => {
  test.each([false, true])("preserves sections, links and JSON-LD (configured URLs: %s)", async (hasLinks) => {
    runtime.clock = Date.parse(clock);
    vi.stubEnv("NEXT_PUBLIC_LIVE_LUMA_URL", hasLinks ? "https://lu.ma/fixture-webinar" : "");
    vi.stubEnv("NEXT_PUBLIC_LIVE_YOUTUBE_URL", hasLinks ? "https://www.youtube.com/watch?v=fixtureLive" : "");
    vi.stubEnv("NEXT_PUBLIC_LIVE_YOUTUBE_REPLAY_URL", hasLinks ? "https://www.youtube.com/watch?v=fixtureReplay" : "");
    try {
      await withPublishedLanding(readFreeWebinar,
        (copy) => vi.spyOn(freeWebinarReader, "readFreeWebinar").mockResolvedValue(copy),
        async () => {
          const view = inspect(renderToStaticMarkup(await FreeWebinarPage()));
          const baseline = hasLinks ? configured : fallback;
          if (_name === "open" || _name === "live") {
            expect(view).toEqual(baseline);
            return;
          }
          // The archived page keeps the lesson, replaces the registration FAQ and links back to the series.
          expect(view.jsonLd[0]).not.toMatch(/EventScheduled|EducationEvent/);
          expect(JSON.parse(view.jsonLd[0])["@graph"]).toEqual(
            JSON.parse(baseline.jsonLd[0])["@graph"].filter((node: { "@type": string }) => node["@type"] !== "EducationEvent"),
          );
          expect((await generateMetadata()).title).toEqual({ absolute: "HydroTrail session archive | Weekend MVP Live" });
          expect(view.sections.slice(1, -1)).toEqual(baseline.sections.slice(1, -1));
          expect(view.sections.at(-1)?.links).toEqual([
            [expect.stringMatching(/^mailto:/), "Email John"],
            [workshopHref("hydrotrail-archive", "end"), "Back to Weekend MVP Live"],
          ]);
          if (_name === "replay") {
            expect(view.sections[0].links.map(([href]) => href)).toEqual(["/starter-kit", workshopHref("hydrotrail-archive", "calendar")]);
            expect(view.sections[0].text).not.toMatch(/14 Nov|Browse free ideas/);
          } else {
            expect(view.sections[0].text).toContain(hasLinks ? "An edited replay is on YouTube" : "An edited replay is coming");
            expect(view.sections[0].links.map(([href]) => href)).toEqual([
              ...(hasLinks ? ["https://www.youtube.com/watch?v=fixtureReplay"] : []),
              workshopHref("hydrotrail-archive", "calendar"), "/starter-kit",
            ]);
          }
        },
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

test("the tools answer follows configured tools and the support link keeps its token", async () => {
  const copy = await readFreeWebinar();
  const tools = copy.faq.items.find((item) => item.discriminant === "tools");
  if (!tools) throw new Error("Expected the tools FAQ");
  const saved = LIVE_ASSETS.toolList;
  try {
    LIVE_ASSETS.toolList = [];
    expect(freeFaqItemsVisible(copy.faq).some((item) => item.question === tools.value.question)).toBe(false);
    LIVE_ASSETS.toolList = ["Example editor", "Example runtime"];
    expect(freeFaqItemsVisible(copy.faq).find((item) => item.question === tools.value.question)?.answer)
      .toBe(freeWebinarText(tools.value.answer).replaceAll("{tools}", "Example editor, Example runtime"));
  } finally {
    LIVE_ASSETS.toolList = saved;
  }
  expect(() => validateFreeWebinar({
    ...copy, faq: { ...copy.faq, items: copy.faq.items.filter((item) => item.discriminant !== "support") },
  })).toThrow("{supportEmail}");
});

test("renders the current open-webinar copy and its registration destination", async () => {
  runtime.clock = Date.parse("2026-10-30T12:00:00Z");
  const copy = await readFreeWebinar();
  vi.stubEnv("NEXT_PUBLIC_LIVE_LUMA_URL", "https://lu.ma/fixture-webinar");
  try {
    const view = inspect(renderToStaticMarkup(await FreeWebinarPage()));
    expect(view.sections[0].text).toContain(freeWebinarText(copy.hero.open.body).replace(/\s+/g, " ").trim());
    expect(view.sections.flatMap(({ links }) => links).some(([href]) => href === "https://lu.ma/fixture-webinar")).toBe(true);
  } finally {
    vi.unstubAllEnvs();
  }
});

test("the published search metadata preserves the event title and description", async () => {
  runtime.clock = FREE_WEBINAR.startAt - 1;
  const event = JSON.parse(open.jsonLd[0])["@graph"].find((node: { "@type": string }) => node["@type"] === "EducationEvent");
  await withPublishedLanding(readFreeWebinar,
    (copy) => vi.spyOn(freeWebinarReader, "readFreeWebinar").mockResolvedValue(copy),
    async () => {
      const metadata = await generateMetadata();
      expect(metadata.title).toEqual({ absolute: event.name });
      expect(metadata.description).toBe(event.description);
      expect(metadata.openGraph).toMatchObject({ title: event.name, description: event.description });
      expect(metadata.twitter).toMatchObject({ title: event.name, description: event.description });
    },
  );
});

test("edited metadata keeps the configured webinar facts", async () => {
  const copy = await readFreeWebinar();
  runtime.clock = FREE_WEBINAR.startAt - 1;
  const title = `Workshop replay | ${FREE_WEBINAR.title}`;
  const description = "A 60-minute session on Sat 31 Oct 2026, 16:00 GMT, with a 7-day replay.";
  const spy = vi.spyOn(freeWebinarReader, "readFreeWebinar").mockResolvedValue(validateFreeWebinar({
    ...copy,
    seoTitle: "Workshop replay | {eventTitle}",
    seoDescription: "A {durationMinutes}-minute session on {sessionStart}, with a {replayDays}-day replay.",
  }));
  try {
    const metadata = await generateMetadata();
    expect(metadata.title).toEqual({ absolute: title });
    expect(metadata.description).toBe(description);
    expect(metadata.openGraph).toMatchObject({ title, description });
    const view = inspect(renderToStaticMarkup(await FreeWebinarPage()));
    expect(JSON.parse(view.jsonLd[0])["@graph"]).toContainEqual(expect.objectContaining({
      "@type": "EducationEvent", name: FREE_WEBINAR.title, description,
      startDate: new Date(FREE_WEBINAR.startAt).toISOString(),
    }));
  } finally {
    spy.mockRestore();
  }
  expect(() => validateFreeWebinar({ ...copy, seoTitle: "A made-up session title" })).toThrow("{eventTitle}");
  expect(() => validateFreeWebinar({ ...copy, seoDescription: copy.seoDescription + " {sessionStart}" })).toThrow("{sessionStart}");
});

test("the HydroTrail outline has no registration promises after the replay window", async () => {
  runtime.clock = FREE_WEBINAR.replayEndsAt;
  const { sections } = inspect(renderToStaticMarkup(await FreeWebinarPage()));
  expect(sections[0].text).toContain("HydroTrail session outline");
  expect(sections.map(s => s.text).join(" ")).not.toMatch(/Register on Luma|Save my free seat/);
  expect((await generateMetadata()).description).not.toContain("Register for reminders");
});
