// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render as renderClient,
} from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import Workshop, {
  generateMetadata as workshopMetadata,
} from "@/app/(workshops)/live/[sessionId]/page";
import LiveHub, { generateMetadata } from "@/app/(workshops)/live/page";
import { readLiveHub, validateLiveHub } from "@/lib/landing/read-live-hub";
import { Q1_SESSIONS } from "@/lib/live/q1";
import type { WorkshopAvailability } from "@/lib/live/availability";
import { FREE_WEBINAR } from "@/lib/live/config";
import * as calendar from "@/lib/live/calendar";
import { hubScheduleAt } from "@/lib/live/hub";

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  notFound: () => {
    throw Error("not found");
  },
  redirect: (url: string) => {
    throw Error("redirect " + url);
  },
}));
vi.mock("@/lib/fonts", () => ({
  newsreaderEditorial: { variable: "newsreader-test" },
}));
const runtime = vi.hoisted(() => ({
  now: 0,
  seats: {} as WorkshopAvailability,
  outage: false,
  track: vi.fn(),
}));
vi.mock("@/lib/live/workshop-attrib", () => ({
  readWorkshopAttribution: () => ({}),
  trackWorkshopRegistration: runtime.track,
}));
vi.mock("@/lib/live/now", () => ({ readLiveClockMs: () => runtime.now }));
vi.mock("@/lib/live/availability", () => ({
  readWorkshopAvailability: async () => {
    if (runtime.outage) throw Error("unavailable");
    return runtime.seats;
  },
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  runtime.track.mockClear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  runtime.now = Date.parse("2027-01-01T01:00:00Z");
  runtime.seats = Object.fromEntries(
    Q1_SESSIONS.map((s) => [
      s.id,
      {
        status: "open",
        startsAt: Date.parse(s.startsAt),
        endsAt: Date.parse(s.endsAt),
        registrationClosesAt: Date.parse(s.endsAt),
        revision: 1,
      },
    ]),
  );
  runtime.outage = false;
  vi.stubEnv("NEXT_PUBLIC_LIVE_YOUTUBE_REPLAY_URL", "");
});

async function render(theme?: string | string[]) {
  const props = { searchParams: Promise.resolve({ theme }) };
  const html = renderToStaticMarkup(await LiveHub(props));
  const doc = new DOMParser().parseFromString(html, "text/html");
  return {
    doc,
    metadata: await generateMetadata(props),
    text: doc.querySelector("main")!.textContent,
    heading: doc.querySelector("h1")!.textContent,
    date: doc.querySelector("#calendar article:has(h3) time")?.textContent,
    schema:
      JSON.parse(
        doc.querySelector('script[type="application/ld+json"]')?.textContent ??
          "{}",
      )["@graph"] ?? [],
  };
}

test("catalogue contains all eleven one-hour Saturday workshops, including the January 23 clinic", () => {
  expect(Q1_SESSIONS).toHaveLength(11);
  expect(new Set(Q1_SESSIONS.map((s) => s.theme)).size).toBe(5);
  Q1_SESSIONS.forEach((s, i) => {
    const day = Date.UTC(2027, 0, 16 + i * 7, 15);
    expect(Date.parse(s.startsAt)).toBe(day);
    expect(Date.parse(s.endsAt)).toBe(day + 3600000);
    expect(s.id).toBe(s.startsAt.slice(0, 10) + "-" + s.theme);
  });
  expect(Q1_SESSIONS[1].theme).toBe("projects-vs-code");
});

test("the calendar links to the same sessions as the event graph and honours theme filters", async () => {
  const page = await render("builder-choice");
  expect(page.heading).toContain("Pick an AI app builder");
  expect(page.date).toContain("30 January");
  expect(page.doc.querySelectorAll("#calendar article")).toHaveLength(2);
  expect(page.doc.querySelector("form")).toBeNull();
  expect(page.metadata.openGraph?.description).toBe(page.metadata.description);
  expect(page.metadata.twitter?.description).toBe(page.metadata.description);
  expect(page.metadata.alternates).toEqual({ canonical: "/live" });
  expect(page.schema).toHaveLength(2);
  expect(page.schema[0]).toMatchObject({
    name: Q1_SESSIONS[2].title,
    startDate: "2027-01-30T15:00:00.000Z",
    isAccessibleForFree: true,
  });
  expect((await render("hosting-payments")).date).toContain("6 February");
  for (const invalid of [
    undefined,
    "constructor",
    "invalid",
    ["builder-choice", "builder-choice"],
  ])
    expect((await render(invalid)).date).toContain("16 January");
});

const detailProps = (sessionId: string) => ({
  params: Promise.resolve({ sessionId }),
});
test("all eleven standalone pages match the advertised date, schedule, URL and open form", async () => {
  const hub = await render();
  expect(new Set(Q1_SESSIONS.map((s) => s.title)).size).toBe(11);
  for (const [i, session] of Q1_SESSIONS.entries()) {
    const path = "/live/" + session.id;
    expect(
      hub.doc.querySelector("#calendar a[href='" + path + "']"),
    ).toBeTruthy();
    expect(hub.schema[i].url).toMatch(new RegExp(path + "$"));
    const illustration = "/image/workshops/" + session.id;
    const thumbnail = hub.doc.getElementById(session.id)?.querySelector("img");
    expect(decodeURIComponent(thumbnail?.src ?? "")).toContain(
      illustration + ".webp",
    );
    expect(thumbnail?.getAttribute("loading")).toBe("lazy");
    expect(hub.schema[i].image).toContain(illustration + "-share.jpg");
    const props = detailProps(session.id);
    const meta = await workshopMetadata(props);
    expect(meta.alternates?.canonical).toBe(path);
    expect(meta.openGraph?.url).toBe(path);
    expect(meta.openGraph?.images).toEqual([
      {
        url: hub.schema[i].image,
        width: 1200,
        height: 630,
        alt: session.title,
      },
    ]);
    expect(meta.twitter?.images).toEqual([hub.schema[i].image]);
    expect(meta.description).toContain(session.outcome);
    const doc = new DOMParser().parseFromString(
      renderToStaticMarkup(await Workshop(props)),
      "text/html",
    );
    expect(doc.querySelector("h1")?.textContent).toContain(session.accent);
    const hero = doc.querySelector("main img");
    expect(decodeURIComponent(hero?.getAttribute("src") ?? "")).toContain(
      illustration + ".webp",
    );
    expect(hero?.getAttribute("loading")).toBe("eager");
    for (const text of [
      session.intro,
      session.audience,
      session.prerequisites,
      ...session.takeaways,
      session.demo,
      session.exercise,
      session.questions,
      "15:55–16:00",
    ])
      expect(doc.body.textContent).toContain(text);
    expect(
      doc.querySelector("form input[name=marketing]")?.hasAttribute("checked"),
    ).toBe(true);
    expect(doc.querySelector("form button[type=submit]")?.textContent).toBe(
      "Register free and subscribe",
    );
    expect(doc.querySelector("form")?.textContent).not.toMatch(
      /paid|offers|checkout|beehiiv/i,
    );
    expect(doc.querySelector('a[href*="luma.com"]')).toBeNull();
    expect(
      JSON.parse(
        doc.querySelector('script[type="application/ld+json"]')!.textContent!,
      )["@graph"],
    ).toEqual([hub.schema[i]]);
  }
});
test("legacy Luma referrals resolve the exact date and preserve campaign tags", async () => {
  const id = Q1_SESSIONS[10].id;
  await expect(
    LiveHub({
      searchParams: Promise.resolve({
        theme: "claude-projects",
        utm_source: "luma",
        utm_content: id,
      }),
    }),
  ).rejects.toThrow(
    "redirect /live/" + id + "?utm_source=luma&utm_content=" + id,
  );
  await expect(Workshop(detailProps("no-such-page"))).rejects.toThrow(
    "not found",
  );
});
test("operator overrides update the timed agenda and ineligible direct links never switch to another date", async () => {
  const session = Q1_SESSIONS[0],
    props = detailProps(session.id);
  const html = async () => renderToStaticMarkup(await Workshop(props));
  const seat = runtime.seats[session.id];
  seat.startsAt += 86400000 + 3600000;
  seat.endsAt = seat.startsAt + 3600000;
  seat.status = "announced";
  expect(await html()).toContain("16:20–16:40");
  expect(await html()).toContain("17 January");
  expect(await html()).toContain("Registration opens soon");
  for (const status of [
    "announced",
    "closed",
    "postponed",
    "cancelled",
    "full",
  ] as const) {
    seat.status = status;
    const output = await html();
    expect(output).toContain(session.id + ".webp");
    expect(output).not.toMatch(
      /<form|EducationEvent|Register free|luma.com/,
    );
  }
  runtime.outage = true;
  expect(await html()).not.toMatch(
    /<form|EducationEvent|Registration opens soon/,
  );
  expect(await html()).toContain("Check availability again");
});

test("full, closed, postponed, unconfirmed and cancelled roll only to the next session of the same theme", async () => {
  for (const status of ["full", "closed", "postponed", "cancelled"] as const) {
    runtime.seats[Q1_SESSIONS[2].id].status = status;
    expect((await render("builder-choice")).date).toContain("6 March");
  }
  delete runtime.seats[Q1_SESSIONS[7].id];
  const empty = await render("builder-choice");
  expect(empty.doc.querySelector("form")).toBeNull();
  expect(empty.doc.querySelector('a[href="/live"]')).not.toBeNull();
  expect(empty.schema).toEqual([]);
  expect(empty.doc.querySelector('a[href="/5-to-9-starter"]')).not.toBeNull();
});

test("the hour ends exactly and live sessions never appear in scheduled markup", async () => {
  runtime.now = Date.parse("2027-01-16T15:59:59Z");
  expect((await render()).date).toContain("16 January");
  expect((await render()).schema).toHaveLength(10);
  const schedule = () =>
    hubScheduleAt(runtime.now, undefined, undefined, runtime.seats);
  expect(schedule().events[0].phase).toBe("live");
  runtime.seats[Q1_SESSIONS[0].id].registrationClosesAt = runtime.now;
  expect(schedule().events[0].phase).toBe("live");
  expect(schedule().bookable[0].id).toBe(Q1_SESSIONS[1].id);
  runtime.now = Date.parse("2027-01-16T16:00:00Z");
  expect(schedule().archive[0].session.id).toBe(Q1_SESSIONS[0].id);
  expect((await render()).date).toContain("23 January");
  runtime.now = Date.parse("2027-03-27T16:00:00Z");
  const ended = await render("projects-vs-code");
  expect(ended.text).not.toMatch(
    /31 Oct|16 January|27 March|Register free|\/ideas\/undefined/,
  );
  expect(ended.doc.querySelector("form")).toBeNull();
  expect(ended.doc.querySelector('a[href="/newsletter"]')).not.toBeNull();
  expect(ended.schema).toEqual([]);
});

test("no booking data never promotes a legacy paid date or a draft workshop", async () => {
  runtime.seats = {};
  runtime.now = FREE_WEBINAR.endAt;
  const result = await render();
  expect(result.text).toContain("Check your email for the replay");
  expect(result.text).not.toContain("Build-Along");
  expect(result.doc.querySelector("form")).toBeNull();
  runtime.now = FREE_WEBINAR.replayEndsAt;
  expect((await render()).text).not.toContain("Public replay pending");
  vi.stubEnv(
    "NEXT_PUBLIC_LIVE_YOUTUBE_REPLAY_URL",
    "https://youtube.com/watch?v=fixtureLive",
  );
  const page = await render();
  expect(page.doc.querySelector('a[href="/live/48-hours"]')).not.toBeNull();
  expect(page.text).toContain("Watch the replay");
  expect(page.schema).toEqual([]);
  runtime.outage = true;
  expect((await render()).text).toContain("Check availability again");
});

test("editor accepts reordering and rejects missing sections", async () => {
  const copy = await readLiveHub();
  const sections = [...copy.sections].reverse();
  expect(validateLiveHub({ ...copy, sections }).sections).toEqual(sections);
  expect(() =>
    validateLiveHub({ ...copy, sections: sections.slice(1) }),
  ).toThrow("one of each");
});

test("a closed date stays selected until explicitly removed, retaining guest details", async () => {
  const props = detailProps(Q1_SESSIONS[2].id);
  vi.stubGlobal("requestAnimationFrame", vi.fn());
  const ui = renderClient(await Workshop(props));
  const email = ui.getByLabelText("Email address");
  fireEvent.focus(email);
  fireEvent.change(email, { target: { value: "guest@example.com" } });
  fireEvent.click(ui.getByLabelText(/Send me the Weekend MVP newsletter/));
  runtime.seats[Q1_SESSIONS[2].id].status = "full";
  ui.rerender(await Workshop(props));
  expect(ui.getByRole("alert").textContent).toContain("full");
  expect(ui.container.querySelector("aside time")?.textContent).toContain(
    "30 January",
  );
  expect(ui.container.querySelector("button[type=submit]")).toBeNull();
  fireEvent.click(ui.getByText("Remove unavailable dates"));
  fireEvent.click(ui.getByRole("button", { name: /Select Saturday 6 March/ }));
  fireEvent.click(ui.getByText(/Continue with 1 date/));
  expect(ui.queryByRole("alert")).toBeNull();
  expect(ui.container.querySelector("aside time")?.textContent).toContain(
    "6 March",
  );
  expect((ui.getByLabelText("Email address") as HTMLInputElement).value).toBe(
    "guest@example.com",
  );
  expect(ui.container.querySelector("button[type=submit]")?.textContent).toBe(
    "Register free",
  );
  const post = vi
    .fn<(url: string, init: RequestInit) => Promise<Response>>()
    .mockResolvedValue(Response.json({ ok: true, created: true }));
  vi.stubGlobal("fetch", post);
  fireEvent.click(ui.container.querySelector("button[type=submit]")!);
  const done = await ui.findByRole("status");
  expect(JSON.parse(String(post.mock.calls[0][1].body))).toMatchObject({
    email: "guest@example.com",
    marketing: false,
    revision: 1,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    sessionId: Q1_SESSIONS[7].id,
  });
  runtime.seats[Q1_SESSIONS[7].id].status = "closed";
  ui.rerender(await Workshop(props));
  expect(done.textContent).toContain("6 March");
  expect(ui.getByRole("button", { name: "Add to calendar" })).toBeTruthy();
});

async function dateForm(theme?: string) {
  vi.stubGlobal("requestAnimationFrame", vi.fn());
  const props = { searchParams: Promise.resolve({ theme }) };
  const ui = renderClient(await LiveHub(props));
  const post = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
  vi.stubGlobal("fetch", post);
  fireEvent.click(ui.getByRole("button", { name: "Choose dates" }));
  expect(ui.container.querySelector("#calendar img")).toBeNull();
  const toggleAll = () =>
    fireEvent.click(ui.getByRole("button", { name: /Select all|Clear all/ }));
  const toggle = (day: string) =>
    fireEvent.click(
      ui.getByRole("button", { name: new RegExp("Select Saturday " + day) }),
    );
  const review = () =>
    fireEvent.click(ui.getByRole("button", { name: /Continue with/ }));
  const submit = () => {
    if (!ui.container.querySelector("form")) review();
    fireEvent.change(ui.getByLabelText("Email address"), {
      target: { value: "guest@example.com" },
    });
    fireEvent.click(ui.container.querySelector("button[type=submit]")!);
  };
  const payload = () => JSON.parse(String(post.mock.calls[0][1].body));
  return { ui, props, post, toggleAll, toggle, review, submit, payload };
}
test("themed signups include all 11 dates, allow clearing, and submit one request", async () => {
  const { ui, post, toggleAll, review, submit, payload } =
    await dateForm("builder-choice");
  toggleAll();
  expect(ui.getByText(/Continue with 11 dates/)).toBeTruthy();
  toggleAll();
  expect(ui.getByText(/Continue with 0 dates/).hasAttribute("disabled")).toBe(
    true,
  );
  toggleAll();
  review();
  expect(ui.getByRole("checkbox", { checked: true })).toBeTruthy();
  expect(
    ui.container.querySelector("button[type=submit]")?.textContent,
  ).toContain("and subscribe");
  post.mockResolvedValue(
    Response.json({
      ok: true,
      results: Q1_SESSIONS.map(({ id }) => ({
        sessionId: id,
        ok: true,
        created: false,
      })),
    }),
  );
  submit();
  const confirmation = await ui.findByRole("status");
  expect(payload().sessions).toEqual(
    Q1_SESSIONS.map(({ id }) => ({ sessionId: id, revision: 1 })),
  );
  expect(payload().timeZone).toBe(
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  expect(payload().marketing).toBe(true);
  expect(post).toHaveBeenCalledTimes(1);
  expect(confirmation.querySelectorAll("time")).toHaveLength(11);
  expect(runtime.track).not.toHaveBeenCalled();
});

test("a partial batch shows conflicts, tracks only newly created seats and downloads only confirmations", async () => {
  const { ui, post, toggle, submit, payload } = await dateForm();
  toggle("16 January");
  toggle("23 January");
  toggle("6 March");
  const [first, second, third] = [
    Q1_SESSIONS[0],
    Q1_SESSIONS[1],
    Q1_SESSIONS[7],
  ];
  post.mockResolvedValue(
    Response.json({
      ok: true,
      results: [
        { sessionId: second.id, ok: false, error: "full" },
        { sessionId: third.id, ok: true, created: false },
        { sessionId: first.id, ok: true, created: true },
      ],
    }),
  );
  submit();
  const confirmation = await ui.findByRole("status");
  expect(
    payload().sessions.map((item: { sessionId: string }) => item.sessionId),
  ).toEqual([first.id, second.id, third.id]);
  expect(ui.getByText(/2 of 3 workshops confirmed/)).toBeTruthy();
  expect(confirmation.textContent).toMatch(/Not registered.*23 January.*full/);
  expect(confirmation.textContent).toMatch(
    /Confirmed dates.*16 January.*6 March/,
  );
  expect(runtime.track).toHaveBeenCalledExactlyOnceWith(
    first.id,
    first.theme,
    Date.parse(first.startsAt),
  );
  const file = vi.spyOn(calendar, "workshopCalendarFile");
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  const BrowserURL = URL;
  vi.stubGlobal(
    "URL",
    class extends BrowserURL {
      static createObjectURL() {
        return "blob:in-memory";
      }
      static revokeObjectURL() {}
    },
  );
  fireEvent.click(ui.getByRole("button", { name: "Add to calendar" }));
  const ics = file.mock.results[0].value as string;
  expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  expect(ics).toContain(first.id);
  expect(ics).toContain(third.id);
  expect(ics).not.toContain(second.id);
});

test("refresh never replaces or silently removes selected dates or adds newly-opened dates", async () => {
  const [first, second, third] = Q1_SESSIONS;
  runtime.seats[third.id].status = "closed";
  const { ui, props, post, toggleAll, submit, payload } = await dateForm();
  toggleAll();
  expect(ui.getByText(/Continue with 10 dates/)).toBeTruthy();
  runtime.seats[third.id].status = "open";
  runtime.seats[first.id].revision++;
  runtime.seats[second.id].status = "cancelled";
  ui.rerender(await LiveHub(props));
  expect(ui.getByText(/Continue with 10 dates/)).toBeTruthy();
  expect(ui.getByRole("alert").textContent).toMatch(
    /16 January.*changed.*23 January.*cancelled/,
  );
  expect(ui.container.querySelector("button[type=submit]")).toBeNull();
  fireEvent.click(ui.getByRole("button", { name: "Remove unavailable dates" }));
  expect(ui.getByText(/Continue with 8 dates/)).toBeTruthy();
  post.mockResolvedValue(
    Response.json({ ok: false, error: "limited" }, { status: 429 }),
  );
  submit();
  expect((await ui.findByRole("alert")).textContent).toContain("wait");
  expect(payload().sessions).toEqual(
    Q1_SESSIONS.slice(3).map(({ id }) => ({ sessionId: id, revision: 1 })),
  );
  expect(runtime.track).not.toHaveBeenCalled();
});

test("the announced series is visible before setup without registering, exposing provider links or claiming seats", async () => {
  runtime.seats = {};
  const page = await render();
  expect(page.heading).toContain("Free Saturday");
  expect(page.text).toContain("Registration opens soon");
  expect(page.text).toContain("16 January");
  expect(page.text).toContain("27 March");
  expect(page.metadata.description).toContain("Registration opens soon");
  expect(page.doc.querySelectorAll("#calendar article")).toHaveLength(11);
  expect(page.doc.querySelector('a[href="/newsletter"]')).not.toBeNull();
  expect(page.doc.querySelector('a[href="/5-to-9-starter"]')).not.toBeNull();
  expect(page.doc.querySelector('form, a[href*="luma.com"]')).toBeNull();
  expect(page.text).not.toContain("Register free");
  expect(page.schema).toEqual([]);
  const themed = await render("builder-choice");
  expect(themed.heading).toContain("Pick an AI app builder");
  expect(themed.text).toContain("30 January");
  expect(themed.text).not.toContain("16 January");
  expect(themed.doc.querySelectorAll("#calendar article")).toHaveLength(2);
  expect(themed.doc.querySelector('a[href="/live"]')).not.toBeNull();
  runtime.now = Date.parse(Q1_SESSIONS[0].startsAt);
  expect((await render()).date).toContain("23 January");
  runtime.now = Date.parse(Q1_SESSIONS[10].endsAt);
  expect((await render()).text).not.toContain("Registration opens soon");
});

test("operator actions override announced dates, outages hide them and an open date always wins the hero", async () => {
  const [a, b, c, d, e, f] = Q1_SESSIONS;
  delete runtime.seats[a.id];
  runtime.seats[b.id].status = "cancelled";
  runtime.seats[c.id].status = "postponed";
  runtime.seats[d.id].status = "closed";
  runtime.seats[e.id].status = "full";
  const mixed = await render();
  expect(mixed.doc.querySelector("main a")?.getAttribute("href")).toBe(
    "/live/" + f.id,
  );
  expect(mixed.doc.querySelector("form")).toBeNull();
  expect(mixed.text).toContain("16 January");
  expect(mixed.text).not.toMatch(
    /23 January|30 January|6 February|13 February/,
  );
  expect(mixed.schema[0].name).toBe(f.title);
  expect(mixed.metadata.twitter?.images).toEqual([mixed.schema[0].image]);
  expect(
    decodeURIComponent(
      mixed.doc.querySelector("main img")?.getAttribute("src") ?? "",
    ),
  ).toContain(f.id + ".webp");
  expect(mixed.schema).toHaveLength(6);
  runtime.outage = true;
  const down = await render();
  expect(down.text).toContain("Check availability again");
  expect(down.text).not.toMatch(/Registration opens soon|16 January/);
});

test("saving a room keeps the new time visible without a booking option", async () => {
  const first = Q1_SESSIONS[0];
  const startsAt = Date.parse("2027-01-17T14:00:00Z");
  runtime.seats = {
    [first.id]: {
      ...runtime.seats[first.id],
      status: "announced",
      startsAt,
      endsAt: startsAt + 3_600_000,
    },
  };
  const page = await render();
  expect(page.text).toContain("17 January");
  expect(
    decodeURIComponent(
      page.doc.querySelector("main img")?.getAttribute("src") ?? "",
    ),
  ).toContain(first.id + ".webp");
  expect(page.text).not.toContain("16 January");
  expect(page.text).toContain("Registration opens soon");
  expect(page.doc.querySelectorAll("#calendar article")).toHaveLength(11);
  expect(page.doc.querySelector('form, a[href*="luma.com"]')).toBeNull();
  expect(page.schema).toEqual([]);
  runtime.now = startsAt;
  expect((await render()).text).not.toContain("17 January");
});

test("a direct registration books only its exact date and skips marketing when unchecked", async () => {
  vi.stubGlobal("requestAnimationFrame", vi.fn());
  const post = vi
    .fn()
    .mockResolvedValue(Response.json({ ok: true, created: true }));
  vi.stubGlobal("fetch", post);
  const last = Q1_SESSIONS[10];
  const ui = renderClient(await Workshop(detailProps(last.id)));
  fireEvent.change(ui.getByLabelText("Email address"), {
    target: { value: "guest@example.test" },
  });
  fireEvent.click(ui.getByRole("checkbox", { checked: true }));
  fireEvent.click(ui.getByRole("button", { name: "Register free" }));
  await ui.findByRole("status");
  expect(post).toHaveBeenCalledTimes(1);
  const request = JSON.parse(post.mock.calls[0][1].body);
  expect(request).toMatchObject({
    sessionId: last.id,
    revision: 1,
    marketing: false,
  });
  expect(request).not.toHaveProperty("sessions");
  expect(runtime.track).toHaveBeenCalledExactlyOnceWith(
    last.id,
    last.theme,
    Date.parse(last.startsAt),
  );
});

test("filtering the multi-date list preserves dates selected in another month", async () => {
  const { ui, toggle, submit, post, payload } = await dateForm();
  toggle("16 January");
  fireEvent.click(ui.getByRole("button", { name: "Mar" }));
  expect(ui.container.querySelectorAll("#calendar article")).toHaveLength(4);
  toggle("27 March");
  post.mockResolvedValue(
    Response.json({
      ok: true,
      results: [Q1_SESSIONS[0], Q1_SESSIONS[10]].map((s) => ({
        sessionId: s.id,
        ok: true,
        created: true,
      })),
    }),
  );
  submit();
  await ui.findByRole("status");
  expect(payload().sessions).toEqual(
    [Q1_SESSIONS[0], Q1_SESSIONS[10]].map((s) => ({
      sessionId: s.id,
      revision: 1,
    })),
  );
});
