// @vitest-environment jsdom

import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/fonts", () => ({
  newsreaderEditorial: { variable: "newsreader-test" },
}));

import GrokBotMasterclassPage, { generateMetadata } from "../../app/(marketing)/grok-bot-masterclass/page";
import { WAITLIST_DATE_MODIFIED } from "../../app/(marketing)/grok-bot-masterclass/dates";
import {
  GROK_BOT_MASTERCLASS_WAITLIST_TAG,
  subscribeViaApi,
} from "../../lib/beehiiv-client";

let html: string;
let metadata: Awaited<ReturnType<typeof generateMetadata>>;

beforeAll(async () => {
  html = renderToStaticMarkup(GrokBotMasterclassPage());
  metadata = await generateMetadata();
});

function snapshot(source: string) {
  const document = new DOMParser().parseFromString(source, "text/html");
  const text = (node: Element) => node.textContent.replace(/\s+/g, " ").trim();
  const main = document.querySelector("main#waitlist-content");
  if (!main) throw new Error("Waitlist main element missing");
  return {
    sections: Array.from(main.querySelectorAll(":scope > section"), (section) => ({
      id: section.getAttribute("aria-labelledby"),
      text: text(section),
    })),
    jsonLd: Array.from(main.querySelectorAll('script[type="application/ld+json"]'), (script) => script.textContent),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Grok Bot masterclass waitlist page", () => {
  test("renders the hero, six modules, what-you-get, FAQ and final capture", () => {
    const { sections, jsonLd } = snapshot(html);
    expect(sections.map((section) => section.id)).toEqual([
      "waitlist-hero-title",
      "waitlist-modules-title",
      "waitlist-what-you-get-title",
      "waitlist-faq-title",
      "waitlist-final-title",
    ]);
    expect(sections[0].text).toContain("Run your 5-to-9 with an AI team.");
    expect(sections[0].text).toContain("The full system, every bot, every prompt.");
    // The hero body uses &rsquo; in JSX, which textContent decodes to U+2019.
    expect(sections[0].text).toContain("Join the waitlist and you’ll get first access when it opens.");
    expect(jsonLd.join("")).toContain("/grok-bot-masterclass");
  });

  test("lists the six masterclass modules in order", () => {
    const document = new DOMParser().parseFromString(html, "text/html");
    const titles = [...document.querySelectorAll('[aria-labelledby="waitlist-modules-title"] h3')]
      .map((node) => node.textContent?.trim());
    expect(titles).toEqual([
      "The Interview",
      "The Starter Team",
      "The Money Bot",
      "Plan My Week",
      "Departments",
      "Training Your Bots",
    ]);
  });

  test("promises no price, no date and no scarcity anywhere on the page", () => {
    expect(html).not.toContain("$");
    expect(html).not.toContain("£");
    expect(html).not.toMatch(/spots left|only \d+|closes|ending soon/i);
    // Apostrophes render escaped in raw HTML; assert on decoded text.
    const text = new DOMParser().parseFromString(html, "text/html").body.textContent ?? "";
    expect(text).toContain("No price is set yet");
    expect(text).toContain("There's no date yet");
    expect(text).toContain("joining the waitlist costs nothing");
  });

  test("renders the FAQ in order with only the first question expanded", () => {
    const document = new DOMParser().parseFromString(html, "text/html");
    const rows = [...document.querySelectorAll<HTMLDetailsElement>('[aria-labelledby="waitlist-faq-title"] details')];
    expect(rows.map((row) => row.querySelector("summary")?.firstChild?.textContent?.trim())).toEqual([
      "What is the masterclass?",
      "When does it open?",
      "How much will it cost?",
    ]);
    expect(rows.map((row) => row.open)).toEqual([true, false, false]);
  });

  test("uses its canonical route and the current search and social copy", () => {
    expect(metadata.alternates?.canonical).toBe("/grok-bot-masterclass");
    expect(metadata.title).toEqual({ absolute: "Grok Bot Masterclass — Join the Waitlist" });
    expect(metadata.description).toContain("Run your 5-to-9 with an AI team");
    expect(metadata.openGraph?.siteName).toBe("Weekend MVP");
    expect(metadata.twitter?.site).toBe("@weekendmvp");
  });

  test("lists the waitlist in the sitemap with a content date", () => {
    expect(readFileSync("app/sitemap.ts", "utf8"))
      .toMatch(/entry\("\/grok-bot-masterclass", \{[^}]*lastModified: new Date\(WAITLIST_DATE_MODIFIED\)/);
    expect(WAITLIST_DATE_MODIFIED).toBe("2026-12-05");
  });

  test("renders two forms with distinct labelled fields and live feedback", () => {
    const document = new DOMParser().parseFromString(html, "text/html");
    const forms = [...document.querySelectorAll("form")];
    expect(forms).toHaveLength(2);

    const fieldIds = forms.map((form) => {
      const label = form.querySelector("label");
      const field = form.querySelector<HTMLInputElement>('input[name="email"]');
      const status = form.querySelector('[aria-live="polite"]');
      expect(label?.textContent).toBe("Email address");
      expect(field?.id).toBe(label?.htmlFor);
      expect(field?.autocomplete).toBe("email");
      expect(status?.id).toBe(`${field?.id}-status`);
      expect(form.querySelector('button[type="submit"]')?.textContent).toBe("Join the waitlist");
      return field?.id;
    });
    expect(new Set(fieldIds).size).toBe(2);
  });

  test("uses the existing subscribe endpoint with the waitlist tag", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, tags_applied: true })),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(subscribeViaApi({
      email: "test@example.com",
      tags: [GROK_BOT_MASTERCLASS_WAITLIST_TAG],
      utmCampaign: "grok-bot-masterclass",
      utmSource: "grok-bot-masterclass-hero",
    })).resolves.toMatchObject({ ok: true, tagsApplied: true });

    expect(fetchMock).toHaveBeenCalledWith("/api/subscribe", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({
        email: "test@example.com",
        utm_campaign: "grok-bot-masterclass",
        utm_source: "grok-bot-masterclass-hero",
        tags: ["grok-bot-masterclass-waitlist"],
      }),
    }));
  });

  test("sends an explicit empty automation list for the tag-only waitlist", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, tags_applied: true })),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(subscribeViaApi({
      email: "test@example.com",
      automationIds: [],
      tags: [GROK_BOT_MASTERCLASS_WAITLIST_TAG],
      utmCampaign: "grok-bot-masterclass",
      utmSource: "grok-bot-masterclass-hero",
    })).resolves.toMatchObject({ ok: true, tagsApplied: true });

    expect(fetchMock).toHaveBeenCalledWith("/api/subscribe", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({
        email: "test@example.com",
        automation_ids: [],
        utm_campaign: "grok-bot-masterclass",
        utm_source: "grok-bot-masterclass-hero",
        tags: ["grok-bot-masterclass-waitlist"],
      }),
    }));
  });

  test("reports a failed tag application even when the subscribe succeeds", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, tags_applied: false })),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(subscribeViaApi({
      email: "test@example.com",
      tags: [GROK_BOT_MASTERCLASS_WAITLIST_TAG],
      utmCampaign: "grok-bot-masterclass",
      utmSource: "grok-bot-masterclass-final",
    })).resolves.toMatchObject({ ok: true, tagsApplied: false });
  });

  test.runIf(process.env.CHECK_BUILT_GUIDE === "1")("renders the current tree and JSON-LD in the production build", () => {
    expect(snapshot(readFileSync(".next/server/app/grok-bot-masterclass.html", "utf8"))).toEqual(snapshot(html));
  });
});
