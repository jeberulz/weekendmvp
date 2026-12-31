// @vitest-environment jsdom

import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import BuildAlongPage, { generateMetadata } from "@/app/(live-checkout)/live/build-along/page";
import { workshopHref } from "@/lib/live/workshop-links";
import { buildAlongText } from "@/app/(live-checkout)/live/build-along/paid-data";
import * as buildAlongReader from "@/lib/landing/read-build-along";
import { readBuildAlong, validateBuildAlong } from "@/lib/landing/read-build-along";
import { withPublishedLanding } from "./fixtures/published-landing";
import { BUILD_ALONG, NEXT_BUILD_ALONG, SALES_OPEN_AT, SEATS_TOTAL } from "@/lib/live/config";
import confirmation from "./fixtures/wp104-build-along/wp104-pr8-paid-confirmation.json";
import ended from "./fixtures/wp104-build-along/wp104-pr8-paid-ended.json";
import preSale from "./fixtures/wp104-build-along/wp104-pr8-paid-pre-sale.json";
import soldEarly from "./fixtures/wp104-build-along/wp104-pr8-paid-sold-early.json";
import soldStandard from "./fixtures/wp104-build-along/wp104-pr8-paid-sold-standard.json";
import soldLive from "./fixtures/wp104-build-along/wp104-pr8-paid-sold-live.json";

const runtime = vi.hoisted(() => ({ clock: 0, sold: 0 }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/live/now", () => ({ readLiveClockMs: () => runtime.clock }));
vi.mock("@/lib/live/seats-server", async () => {
  const { seatsFromSold } = await import("@/lib/live/seats");
  return { loadSeatsInfo: async () => seatsFromSold(runtime.sold) };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

async function renderPage(clock: string, sold: number, thanks = "") {
  runtime.clock = Date.parse(clock);
  runtime.sold = sold;
  const html = renderToStaticMarkup(await BuildAlongPage({ searchParams: Promise.resolve({ thanks }) }));
  return new DOMParser().parseFromString(html, "text/html");
}

function inspect(document: Document) {
  const main = document.body.firstElementChild;
  if (!main?.querySelector("h1")) throw new Error("Build-Along body missing");
  const text = (node: Element) => node.textContent.replace(/\s+/g, " ").trim();
  return {
    sections: Array.from(main.children).filter((node) => node.tagName !== "SCRIPT").map((node) => ({
      tag: node.tagName, id: node.id, text: text(node),
      links: Array.from(node.querySelectorAll("a"), (link) => [link.getAttribute("href"), text(link)]),
      buttons: Array.from(node.querySelectorAll("button"), (button) => [text(button), button.disabled]),
    })),
    jsonLd: Array.from(document.querySelectorAll('script[type="application/ld+json"]'), (script) => script.textContent),
  };
}

test.each([
  ["ended", "2026-11-27T12:00:00Z", 2, "", ended],
  ["confirmation", "2026-11-10T12:00:00Z", 2, "1", confirmation],
  ["pre-sale", "2026-10-30T12:00:00Z", 2, "", preSale],
  ["early-bird sold out", "2026-11-02T12:00:00Z", 20, "", soldEarly],
  ["standard sold out", "2026-11-10T12:00:00Z", 20, "", soldStandard],
  ["workshop live sold out", "2026-11-14T15:30:00Z", 20, "", soldLive],
] as const)("keeps the %s page and its offer in sync", async (state, clock, sold, thanks, expected) => {
  await withPublishedLanding(readBuildAlong,
    (copy) => vi.spyOn(buildAlongReader, "readBuildAlong").mockResolvedValue(copy),
    async () => {
      const view = inspect(await renderPage(clock, sold, thanks));
      const graph = JSON.parse(expected.jsonLd[0])["@graph"];
      const event = graph.find((item: { "@type": string }) => item["@type"] === "EducationEvent");
      if (state === "ended") {
        expect(view.sections.slice(0, 2)).toEqual(ended.sections.slice(0, 2));
        expect(view.sections[2].text).toContain("free Saturday workshops");
        expect(view.sections[3].buttons).toEqual([]);
        expect(view.sections[3].links.map(([href]) => href)).toEqual([workshopHref("build-along-archive", "calendar"), "/starter-kit"]);
        graph.splice(graph.indexOf(event), 1);
        expect(view.jsonLd[0]).not.toMatch(/EventScheduled|EducationEvent|InStock/);
      } else {
        expect(view.sections).toEqual(expected.sections);
        if (state === "pre-sale") {
          delete event.offers.availability;
          event.offers.validFrom = new Date(SALES_OPEN_AT).toISOString();
        } else if (sold === SEATS_TOTAL) {
          event.offers.availability = "https://schema.org/SoldOut";
        }
      }
      expect(view.jsonLd).toHaveLength(1);
      expect(JSON.parse(view.jsonLd[0])["@graph"]).toEqual(graph);
    },
  );
});

test.each([
  ["2026-11-02T12:00:00Z", BUILD_ALONG.earlyBirdUsd],
  ["2026-11-10T12:00:00Z", BUILD_ALONG.standardUsd],
] as const)("renders purchasable tickets and code-owned pricing at %s", async (clock, amount) => {
  const current = await readBuildAlong();
  const document = await renderPage(clock, 2);
  expect(document.body.textContent).toContain(buildAlongText(current.hero.body));
  const ticket = document.querySelector("#ticket")!;
  expect(document.querySelectorAll("#ticket")).toHaveLength(1);
  expect(ticket.querySelector("button")?.textContent).toBe(`Get my ticket, $${amount}`);
  expect(ticket.querySelector("button")?.disabled).toBe(false);
  expect(ticket.textContent).toContain("20 seats. 18 left.");
});

test("requires checkout tokens and rejects price literals in the editable copy", async () => {
  const copy = await readBuildAlong();
  expect(() => validateBuildAlong({ ...copy, personalNote: { ...copy.personalNote, earlyBird: "Early-bird is open." } }))
    .toThrow("{priceLine}");
  expect(() => validateBuildAlong({ ...copy, hero: { ...copy.hero, body: "Buy a ticket for $3." } }))
    .toThrow("code-owned tokens");
});

test("the frozen search copy preserves the published Build-Along metadata", async () => {
  runtime.clock = SALES_OPEN_AT - 1;
  const event = JSON.parse(preSale.jsonLd[0])["@graph"].find((node: { "@type": string }) => node["@type"] === "EducationEvent");
  await withPublishedLanding(readBuildAlong,
    (copy) => vi.spyOn(buildAlongReader, "readBuildAlong").mockResolvedValue(copy),
    async () => {
      const metadata = await generateMetadata();
      const title = "Weekend MVP Build-Along — Build it Saturday, ship it Sunday";
      expect(metadata.title).toEqual({ absolute: title });
      expect(metadata.description).toBe(event.description);
      expect(metadata.openGraph).toMatchObject({ title, description: event.description });
      expect(metadata.twitter).toMatchObject({ title, description: event.description });
    },
  );
});

test("edited Build-Along search copy preserves price and seat configuration", async () => {
  const copy = await readBuildAlong();
  runtime.clock = SALES_OPEN_AT;
  const title = `Workshop notes | ${BUILD_ALONG.title}`;
  const description = `A 2-hour session on Zoom. Sat 14 Nov 2026, 15:00 GMT. $${BUILD_ALONG.standardUsd} for one of ${SEATS_TOTAL} seats.`;
  const spy = vi.spyOn(buildAlongReader, "readBuildAlong").mockResolvedValue(validateBuildAlong({
    ...copy,
    seoTitle: "Workshop notes | {eventTitle}",
    seoDescription: "A {durationHours}-hour session on {platform}. {sessionStart}. {standardPrice} for one of {seatCount} seats.",
  }));
  try {
    const metadata = await generateMetadata();
    expect(metadata.title).toEqual({ absolute: title });
    expect(metadata.description).toBe(description);
    expect(metadata.openGraph).toMatchObject({ title, description });
    const confirmation = inspect(await renderPage("2026-11-10T12:00:00Z", 2, "1"));
    expect(JSON.parse(confirmation.jsonLd[0])["@graph"]).toContainEqual(expect.objectContaining({
      "@type": "EducationEvent", name: BUILD_ALONG.title, description,
      startDate: new Date(BUILD_ALONG.startAt).toISOString(),
      offers: expect.objectContaining({ price: String(BUILD_ALONG.standardUsd) }),
    }));
  } finally {
    spy.mockRestore();
  }
  expect(() => validateBuildAlong({
    ...copy, seoDescription: copy.seoDescription.replace("{standardPrice}", "another price"),
  })).toThrow("{standardPrice}");
  expect(() => validateBuildAlong({
    ...copy, seoDescription: copy.seoDescription + " {extraSeats}",
  })).toThrow("Build-Along search description");
});

test.each(["", "1"])("the last announced date expires even with an old confirmation link (thanks=%s)", async (thanks) => {
  const view = await renderPage(new Date(NEXT_BUILD_ALONG.endAt).toISOString(), 1, thanks);
  expect(view.body.textContent).toContain("This build-along has ended");
  expect(view.body.textContent).not.toMatch(/5 Dec|See you Sat|InStock/);
  expect(view.querySelector('a[href^="/live?utm_source=build-along-archive"]')).toBeTruthy();
  expect(view.querySelector("button")).toBeNull();
});
