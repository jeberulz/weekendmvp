// @vitest-environment jsdom

import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import DarePage, { generateMetadata } from "@/app/(marketing)/dare/page";
import { dareTicketLines } from "@/app/(marketing)/dare/dare-data";
import * as dareReader from "@/lib/landing/read-dare";
import { mapDare, readDare } from "@/lib/landing/read-dare";
import { publishedLandingRoot, withPublishedLanding } from "./fixtures/published-landing";
import { dareText, DURATION_MINUTES, PRICE_USD, usd } from "@/lib/landing/dare-offer";
import published from "./fixtures/wp104-dare/published-page.json";

vi.mock("@/lib/fonts", () => ({ newsreader: { variable: "newsreader-test" } }));

function inspect(html: string) {
  const document = new DOMParser().parseFromString(html, "text/html");
  const text = (node: Element) => node.textContent.replace(/\s+/g, " ").trim();
  const main = document.querySelector("main:has(#seat)");
  if (!main?.nextElementSibling) throw new Error("Dare draft body or sticky bar missing");
  const section = (node: Element) => ({
    id: node.id,
    text: text(node),
    links: Array.from(node.querySelectorAll("a"), (link) => [link.getAttribute("href"), text(link)]),
  });
  return {
    sections: Array.from(main.children, section),
    stickyBar: section(main.nextElementSibling),
    robots: document.querySelector("meta[name=robots]")?.getAttribute("content"),
    jsonLd: Array.from(document.querySelectorAll('script[type="application/ld+json"]'), (script) => script.textContent),
  };
}

test("renders the original draft from the frozen entry, including its placeholders and offers", async () => {
  await withPublishedLanding(readDare,
    (copy) => vi.spyOn(dareReader, "readDare").mockResolvedValue(copy),
    async () => expect(inspect(renderToStaticMarkup(await DarePage()))).toEqual({ ...published, robots: undefined }),
  );
});

test("keeps the current draft noindex with its canonical route", async () => {
  const { copy } = await readDare();
  const metadata = await generateMetadata();
  expect(metadata.robots).toEqual({ index: false, follow: false });
  expect(metadata.alternates).toEqual({ canonical: "/dare" });
  expect(metadata.title).toEqual({ absolute: dareText(copy.seoTitle) });
});

test.runIf(process.env.CHECK_BUILT_GUIDE === "1")("keeps the current draft and noindex in the production HTML", async () => {
  const current = inspect(renderToStaticMarkup(await DarePage()));
  expect(inspect(readFileSync(".next/server/app/dare.html", "utf8"))).toEqual({ ...current, robots: "noindex, nofollow" });
});

test("renders code-owned offer tokens in edited ticket, value stack and waitlist text", async () => {
  const { copy } = await readDare(publishedLandingRoot);
  const draft = mapDare({
    ...copy,
    ticket: {
      ...copy.ticket, eyebrow: "Admission at {price}", ending: "for {duration} minutes",
      intro: "Join for {price}.", introAccent: "Make progress in {duration} minutes.",
      note: "A {price} workshop.", lengthLabel: "The {duration}-minute session",
    },
    sections: copy.sections.map((section) => section.discriminant === "valueStack" ? {
      ...section,
      value: {
        ...section.value, eyebrow: "Available for {price}", preamble: "The bundle is worth {approxValue}.",
        workshop: { ...section.value.workshop, title: "Workshop for {price}", accent: "in {duration} minutes",
          ticketLabel: "Workshop admission at {price}" },
      },
    } : section),
    seatSection: { ...copy.seatSection, eyebrow: "The {price} waitlist", title: "Get started for {price}", accent: "in {duration} minutes" },
  });
  const reader = vi.spyOn(dareReader, "readDare").mockResolvedValue(draft);
  try {
    const { sections } = inspect(renderToStaticMarkup(await DarePage()));
    const text = sections.map((section) => section.text).join(" ");
    expect(text).toContain(`Join for ${usd(PRICE_USD)}.`);
    expect(text).toContain(`A ${usd(PRICE_USD)} workshop.`);
    expect(text).toContain(`Workshop admission at ${usd(PRICE_USD)}`);
    expect(text).toContain(dareText("The bundle is worth {approxValue}."));
    expect(text).toContain(`Get started for ${usd(PRICE_USD)} in ${DURATION_MINUTES} minutes`);
    expect(text).not.toMatch(/\{(?:price|approxValue|duration)\}/);
  } finally {
    reader.mockRestore();
  }
});

test("edits ticket labels and section order without accepting a replacement for the draft date", async () => {
  const { copy, stack } = await readDare();
  const sections = [...copy.sections].reverse();
  expect(mapDare({ ...copy, sections }).sections).toEqual(sections);
  expect(() => mapDare({ ...copy, timezones: { ...copy.timezones, remainder: "on 12 March." } })).toThrow("draft placeholders");
  expect(() => mapDare({ ...copy, ticket: { ...copy.ticket, note: "A $49 workshop." } })).toThrow("monetary amounts");

  const lines = dareTicketLines({ ...stack, workshop: { ...stack.workshop, ticketLabel: "Working session" } });
  expect(lines[0]).toMatchObject({ label: "Working session", value: "$97" });
  expect(lines.map(({ value }) => value)).toEqual(["$97", "$47", "$67", "$147", "$47", "$97", "—"]);
});
