import { load } from "cheerio/slim";
import { describe, expect, it, vi } from "vitest";
import {
  checkWorkshopSubscriber,
  deliverWorkshop,
  type WorkshopDelivery,
} from "@/convex/live/freeDelivery";
import { workshopCalendar, workshopCalendarFile } from "@/lib/live/calendar";
import { Q1_SESSIONS } from "@/lib/live/q1";
import illustrations from "@/convex/live/workshop-images.json";

const session = Q1_SESSIONS[0];
const input: WorkshopDelivery = {
  ...session,
  sessionId: session.id,
  registrationId: "opaque-booking",
  idempotencyKey: "opaque-job",
  generatedAt: Date.parse("2027-01-10T15:00Z"),
  kind: "confirmation",
  revision: 1,
  joinUrl: "https://example.test/room/private",
  email: "guest@example.test",
  marketing: false,
};
const config = {
  resendKey: "test",
  from: "John <live@example.test>",
  beehiivKey: "test",
  publicationId: "pub_test",
  automations: JSON.stringify({
    [session.id]: { attended: "aut_aaa", "no-show": "aut_bbb" },
  }),
};

function provider(status = "active") {
  return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    if (String(url).includes("api.resend.com"))
      return Response.json({ id: "mail" });
    if (String(url).includes("/by_email/") && status === "missing")
      return new Response(null, { status: 404 });
    if (init?.method === "POST")
      return Response.json({ data: { id: "sub_abc", status: "active" } });
    return Response.json({ data: { id: "sub_abc", status } });
  });
}

describe("Workshop delivery", () => {
  it("attaches only the matching illustration, even after a change of date", async () => {
    const seen = new Set<string>();
    for (const { id } of Q1_SESSIONS) {
      const send = provider();
      // All deliveries use the same time and title. Only the permanent ID varies.
      await deliverWorkshop({ ...input, sessionId: id }, config, send);
      const mail = JSON.parse(String(send.mock.calls[0][1]?.body));
      expect(mail.html).toContain("cid:wmvp-workshop");
      expect(mail.html).not.toContain("cid:wmvp-sketch");
      const parts = mail.attachments.filter(
        (part: { content_id: string }) => part.content_id === "wmvp-workshop",
      );
      expect(parts).toHaveLength(1);
      expect(parts[0].content_type).toBe("image/jpeg");
      expect(parts[0].content).toBe(
        illustrations[id as keyof typeof illustrations],
      );
      seen.add(parts[0].content);
    }
    expect(seen.size).toBe(Q1_SESSIONS.length);
  });

  it("falls back to the shared sketch for an unknown session", async () => {
    const send = provider();
    await deliverWorkshop({ ...input, sessionId: "legacy-date" }, config, send);
    const mail = JSON.parse(String(send.mock.calls[0][1]?.body));
    expect(mail.html).toContain("cid:wmvp-sketch");
    expect(mail.html).not.toContain("cid:wmvp-workshop");
  });

  it("sends calendar updates outside Beehiiv, with one stable UID and no public meeting link", async () => {
    const send = provider();
    for (const [revision, kind] of (
      ["confirmation", "update", "cancel"] as const
    ).entries()) {
      await deliverWorkshop({ ...input, kind, revision }, config, send);
      const [url, opts] = send.mock.calls[revision];
      expect(url).toBe("https://api.resend.com/emails");
      expect(opts?.headers).toMatchObject({
        "Idempotency-Key": "wmvp-live-opaque-job",
      });
      const mail = JSON.parse(String(opts?.body));
      const ics = atob(mail.attachments[0].content);
      expect(ics).toContain("UID:" + session.id + "@weekendmvp.app");
      expect(ics).toContain("SEQUENCE:" + revision);
      expect(ics).toContain("DTSTART:20270116T150000Z");
      expect(ics).toContain(
        "METHOD:" + (kind === "cancel" ? "CANCEL" : "REQUEST"),
      );
      expect(ics).not.toContain(input.joinUrl);
      expect(mail.text.includes(input.joinUrl)).toBe(kind !== "cancel");
      expect(mail.html.includes(input.joinUrl)).toBe(kind !== "cancel");
      expect(
        mail.attachments
          .slice(1)
          .every((part: { content_id: string }) =>
            part.content_id.startsWith("wmvp-"),
          ),
      ).toBe(true);
    }
    const ics = workshopCalendar({
      ...input,
      title: "A 🎈".repeat(50) + "\nEND:VEVENT",
    });
    expect(ics).not.toContain(input.email);
    expect(ics).not.toContain("ATTENDEE");
    expect(ics.match(/\r\nEND:VEVENT/g)).toHaveLength(1);
    expect(
      ics
        .split("\r\n")
        .every((line) => new TextEncoder().encode(line).length <= 75),
    ).toBe(true);
  });

  it("escapes guest and workshop details and keeps a single confirmation usable without images", async () => {
    const send = provider();
    const firstName = 'Sam & <img src="bad" onerror="alert(1)">';
    const title = "Build <this> & test it";
    const joinUrl = input.joinUrl + "?a=1&b=2";
    await deliverWorkshop(
      { ...input, firstName, title, joinUrl, timeZone: "Invalid/Zone" },
      config,
      send,
    );
    const mail = JSON.parse(String(send.mock.calls[0][1]?.body));
    const $ = load(mail.html);
    expect($("[onerror],script")).toHaveLength(0);
    expect(mail.html).not.toContain("cid:wmvp-join");
    $("img").remove();
    expect($("h1").text()).toBe(`You’re in, ${firstName}.`);
    expect($("h2").first().text()).toBe(title);
    expect($("body").text()).toContain("Save the date");
    expect($("body").text()).toContain("3–4 pm UK time");
    expect($("body").text()).not.toMatch(/Your other|Invalid\/Zone/);
    expect($("a")).toHaveLength(1);
    expect($("a").text().trim()).toBe("Join the workshop");
    expect($("a").attr("href")).toBe(joinUrl);
  });

  it("offers dark styling without requiring it for artwork, booking information or links", async () => {
    const send = provider();
    await deliverWorkshop({ ...input, firstName: "John" }, config, send);
    const $ = load(JSON.parse(String(send.mock.calls[0][1]?.body)).html);
    for (const name of ["color-scheme", "supported-color-schemes"]) {
      expect($(`meta[name="${name}"]`).attr("content")).toBe("light dark");
    }
    const styles = $("head style").text();
    expect(styles).toContain("@media (prefers-color-scheme: dark)");
    expect(styles).toContain("[data-ogsc] .sheet");
    expect(styles).toContain("[data-ogsc] .button");
    $("head style").remove();
    for (const name of ["logo", "signature", "calendar"]) {
      const art = $(`img[src="cid:wmvp-${name}"]`);
      expect(art.hasClass("ink-art")).toBe(true);
      expect(art.attr("style")).toContain("background-color:");
    }
    expect($('img[src="cid:wmvp-portrait"]').hasClass("ink-art")).toBe(false);
    expect($(".sheet").attr("style")).toMatch(
      /background:#[a-f0-9]+;color:#[a-f0-9]+/,
    );
    expect($(".button").attr("href")).toBe(input.joinUrl);
    expect($("h1").text()).toBe("You’re in, John.");
  });

  it("features the earliest actual date when a booking moves and lists only the other selected date", async () => {
    const send = provider();
    const second = Q1_SESSIONS[1];
    await deliverWorkshop(
      {
        ...input,
        startsAt: "2027-04-04T16:30:00Z",
        endsAt: "2027-04-04T17:30:00Z",
        additionalSessions: [
          {
            ...second,
            sessionId: second.id,
            revision: 1,
            joinUrl: "https://example.test/second",
          },
        ],
      },
      config,
      send,
    );
    const mail = JSON.parse(String(send.mock.calls[0][1]?.body));
    const $ = load(mail.html);
    expect(mail.subject).toBe("You're registered for 2 free workshops");
    expect($("h1").text()).toBe("You’re in.");
    expect($("h2").first().text()).toBe(second.title);
    expect($("a").first().attr("href")).toBe("https://example.test/second");
    expect($("a").last().attr("href")).toBe(input.joinUrl);
    expect($("body").text()).toContain("Save both dates");
    expect($(".when").text()).toBe("4 Apr");
    expect($(".topic").text()).toContain("5:30–6:30 pm UK time");
    expect($("body").text()).not.toMatch(/16 Jan|all 2|Saturdays/);
  });

  it("sends one localised summary and one importable calendar for all eleven dates", async () => {
    const send = provider();
    const additionalSessions = Q1_SESSIONS.slice(1)
      .reverse()
      .map((session) => ({
        ...session,
        sessionId: session.id,
        revision: 2,
        joinUrl: input.joinUrl + "/" + session.id,
      }));
    const batch = {
      ...input,
      additionalSessions,
      timeZone: "Pacific/Auckland",
    };
    await deliverWorkshop(batch, config, send);
    expect(send).toHaveBeenCalledTimes(1);
    const mail = JSON.parse(String(send.mock.calls[0][1]?.body));
    expect(mail.subject).toContain("11 free Saturday workshops");
    expect(mail.text).toContain("Sunday, 17 January");
    expect(mail.text).toContain("Saturday, 16 January");
    expect(mail.text).toContain("Pacific/Auckland");
    expect(mail.text.indexOf("23 January")).toBeLessThan(
      mail.text.indexOf("27 March"),
    );
    const $ = load(mail.html);
    expect($("body").text()).toContain(
      "You’re booked for all 11 Saturday workshops.",
    );
    expect($("body").text()).toContain("Save all 11 dates");
    expect(mail.html).toContain("cid:wmvp-sketch");
    expect(mail.html).not.toContain("cid:wmvp-workshop");
    expect($("body").text()).toContain("Your other 10 workshops");
    expect($(".join img.ink-art")).toHaveLength(10);
    expect($("body").text()).toContain("Sunday, 17 January");
    expect(
      $("body")
        .text()
        .match(/Pacific\/Auckland/g),
    ).toHaveLength(11);
    expect(
      $("a")
        .toArray()
        .map((a) => $(a).attr("href")),
    ).toEqual(
      [input, ...additionalSessions.slice().reverse()].map((s) => s.joinUrl),
    );
    const [calendar, ...images] = mail.attachments;
    expect(calendar.filename).toBe("weekend-mvp.ics");
    const sources = new Set(
      $("img")
        .toArray()
        .map((img) => $(img).attr("src")),
    );
    expect(images).toHaveLength(sources.size);
    for (const image of images) {
      expect(image.content_type).toMatch(/^image\/(png|jpeg)$/);
      expect(atob(image.content).length).toBeGreaterThan(0);
      expect(sources.delete("cid:" + image.content_id)).toBe(true);
    }
    expect(sources.size).toBe(0);
    const ics = atob(mail.attachments[0].content);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(11);
    expect(ics.match(/BEGIN:VCALENDAR/g)).toHaveLength(1);
    expect(ics).not.toMatch(/METHOD:REQUEST|ATTENDEE/);
    expect(ics).not.toContain(input.joinUrl);
    for (const row of [input, ...additionalSessions]) {
      expect(ics).toContain("UID:" + row.sessionId + "@weekendmvp.app");
      expect(mail.text).toContain(row.joinUrl);
    }
    expect(() => workshopCalendarFile([input, input])).toThrow();
    await deliverWorkshop({ ...batch, kind: "reminder1" }, config, send);
    const reminder = JSON.parse(String(send.mock.calls[1][1]?.body));
    expect(reminder.text).toContain(input.joinUrl);
    expect(reminder.text).not.toContain(additionalSessions[0].joinUrl);
  });

  it("withdraws the old invitation and explains a postponement", async () => {
    const send = provider();
    await deliverWorkshop(
      { ...input, kind: "cancel", postponed: true },
      config,
      send,
    );
    const mail = JSON.parse(String(send.mock.calls[0][1]?.body));
    expect(mail.subject).toContain("Workshop postponed");
    expect(mail.text).toContain("replacement date");
    expect(mail.text).not.toContain(input.joinUrl);
    expect(atob(mail.attachments[0].content)).toContain("METHOD:CANCEL");
  });

  it("does not use a subscriber list for essential reminders or replay access", async () => {
    const send = provider();
    for (const kind of ["reminder1", "reminder24", "replay"] as const) {
      await deliverWorkshop(
        { ...input, kind, replayUrl: "https://example.test/replay" },
        config,
        send,
      );
    }
    expect(send.mock.calls.map(([url]) => url)).toEqual(
      Array(3).fill("https://api.resend.com/emails"),
    );
    for (const [, opts] of send.mock.calls) {
      const mail = JSON.parse(String(opts?.body));
      expect(load(mail.html)("a.button")).toHaveLength(1);
      expect(
        mail.attachments.some((part: { filename: string }) =>
          part.filename.endsWith(".ics"),
        ),
      ).toBe(false);
    }
    expect(String(send.mock.calls[2][1]?.body)).toContain("/replay");
    expect(String(send.mock.calls[2][1]?.body)).not.toContain(input.joinUrl);
  });

  it.each([
    ["reminder24", false, "See you tomorrow.", "Join the workshop"],
    ["reminder1", false, "We start soon.", "Join the workshop"],
    ["replay", false, "Your replay is ready.", "Watch the replay"],
    ["update", false, "A change to your booking.", "Join the workshop"],
    ["cancel", true, "We need a new date.", ""],
    ["cancel", false, "Your booking is cancelled.", ""],
  ] as const)(
    "renders %s (postponed=%s) in both formats with only eligible links",
    async (kind, postponed, heading, button) => {
      const send = provider();
      const replayUrl = "https://example.test/recording?id=1&guest=2";
      const firstName = 'Sam <img src="oops" onerror="bad()">';
      const title = "A <test> & a demo";
      await deliverWorkshop(
        {
          ...input,
          kind,
          postponed,
          firstName,
          title,
          replayUrl,
          timeZone: "Pacific/Auckland",
        },
        { ...config, accessKey: "workshop-guest-link-signing-test-value" },
        send,
      );
      expect(send).toHaveBeenCalledTimes(1);
      const mail = JSON.parse(String(send.mock.calls[0][1]?.body));
      const $ = load(mail.html);
      expect($("head style").text()).toContain("[data-ogsc] .sheet");
      expect($("[onerror],script")).toHaveLength(0);
      const sources = new Set(
        $("img")
          .toArray()
          .map((img) => $(img).attr("src")),
      );
      expect(sources.has("cid:wmvp-sketch")).toBe(kind !== "cancel");
      expect(sources.has("cid:wmvp-calendar")).toBe(kind !== "reminder1");
      expect(sources.has("cid:wmvp-check")).toBe(false);
      const calendar = kind === "cancel" || kind === "update";
      if (calendar) {
        const ics = atob(mail.attachments[0].content);
        expect(ics).toContain(
          kind === "cancel" ? "METHOD:CANCEL" : "METHOD:REQUEST",
        );
        expect(ics).not.toMatch(/room|recording|api\/live\/my/);
      }
      for (const part of mail.attachments.slice(calendar ? 1 : 0)) {
        expect(sources.delete("cid:" + part.content_id)).toBe(true);
        expect(atob(part.content).length).toBeGreaterThan(0);
      }
      expect(sources.size).toBe(0);
      $("img,style").remove();
      expect($("h1").text()).toBe(heading);
      expect($("h2").text()).toBe(title);
      expect($(".button").text().trim()).toBe(button);
      for (const body of [mail.text, $("body").text()]) {
        expect(body).toContain(firstName);
        expect(body).toContain("Sunday, 17 January");
        expect(body).toContain("Pacific/Auckland");
      }
      if (kind === "cancel") {
        expect($("a")).toHaveLength(0);
        expect(mail.text).not.toMatch(/https?:/);
        expect(mail.text.includes("still reserved")).toBe(postponed);
        return;
      }
      const link = kind === "replay" ? replayUrl : input.joinUrl;
      expect($("a")).toHaveLength(2);
      expect($(".button").attr("href")).toBe(link);
      expect(mail.text).toContain(link);
      expect(mail.text + mail.html).not.toContain(
        kind === "replay" ? input.joinUrl : "/recording",
      );
      const manage = $(".manage").attr("href")!;
      expect(manage).toContain("/api/live/my/access#");
      expect(mail.text).toContain(manage);
    },
  );

  it("keeps same-day times compact and labels a different local date at midnight", async () => {
    const send = provider();
    for (const timeZone of ["America/New_York", "Asia/Singapore"]) {
      await deliverWorkshop(
        { ...input, kind: "reminder24", timeZone },
        config,
        send,
      );
    }
    const [ny, singapore] = send.mock.calls.map(([, init]) =>
      JSON.parse(String(init?.body)),
    );
    expect(ny.subject).toContain("Tomorrow at 3 pm UK time");
    expect(load(ny.html)(".local").first().text()).toBe("10–11 am in New York");
    expect(ny.text).toContain("10–11 am in New York");
    expect(singapore.text).toContain("Sunday, 17 January");
    expect(load(singapore.html)(".feature").text()).toContain("Asia/Singapore");
  });

  it("rejects an unsafe destination before sending either format", async () => {
    const send = provider();
    for (const kind of ["reminder1", "update", "replay"] as const) {
      await expect(
        deliverWorkshop(
          {
            ...input,
            kind,
            joinUrl: "javascript:void(0)",
            replayUrl: "http://example.test/private",
          },
          config,
          send,
        ),
      ).rejects.toThrow("Workshop delivery could not be verified");
    }
    expect(send).not.toHaveBeenCalled();
  });

  it("uses the revised UK start in summer and falls back safely without local time or name", async () => {
    const send = provider();
    await deliverWorkshop(
      {
        ...input,
        kind: "reminder24",
        startsAt: "2027-04-04T16:30:00Z",
        endsAt: "2027-04-04T17:30:00Z",
        timeZone: "Unknown/Zone",
      },
      config,
      send,
    );
    const mail = JSON.parse(String(send.mock.calls[0][1]?.body));
    expect(mail.subject).toContain("Tomorrow at 5:30 pm UK time");
    expect(mail.text).toContain("Bring an idea");
    expect(mail.html).not.toMatch(/Unknown\/Zone|undefined|api\/live\/my/);
    const $ = load(mail.html);
    expect($(".feature").text()).toContain("5:30–6:30 pm UK time");
    expect($(".feature").text()).toContain("Sunday, 4 April 2027");
  });

  it("sends no marketing without consent, and never reactivates or recreates an unsubscribed reader", async () => {
    const send = provider("inactive");
    for (const kind of [
      "registered",
      "attended",
      "no-show",
      "cancelled",
    ] as const) {
      await deliverWorkshop({ ...input, kind }, config, send);
    }
    expect(send).not.toHaveBeenCalled();
    await deliverWorkshop(
      { ...input, kind: "registered", marketing: true },
      config,
      send,
    );
    expect(send.mock.calls.map(([, opt]) => opt?.method)).toEqual(["GET"]);
    const gone = provider("missing");
    await deliverWorkshop(
      { ...input, kind: "attended", marketing: true },
      config,
      gone,
    );
    expect(gone).toHaveBeenCalledTimes(1);
  });

  it("auto-confirms a new opt-in and uses session-specific tags after activation", async () => {
    const send = provider("missing");
    await deliverWorkshop(
      { ...input, kind: "registered", marketing: true },
      config,
      send,
    );
    const [, create, tag] = send.mock.calls;
    expect(JSON.parse(String(create[1]?.body))).toMatchObject({
      reactivate_existing: false,
      double_opt_override: "off",
      send_welcome_email: false,
    });
    expect(JSON.parse(String(tag[1]?.body)).tags).toEqual([
      "wmvp-live",
      "wmvp-theme-" + session.theme,
      "wmvp-" + session.id + "-registered",
    ]);
    expect(JSON.stringify(send.mock.calls)).not.toContain(input.joinUrl);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it.each([
    ["existing", false],
    ["conflict", false],
    ["older", false],
    ["different campaign", false],
    ["created", true],
  ] as const)(
    "counts only verified newly created subscriptions (%s)",
    async (scenario, expected) => {
      const send = vi.fn<typeof fetch>();
      const existing = () =>
        Response.json({ data: { id: "sub_existing", status: "active" } });
      if (scenario === "existing") send.mockResolvedValueOnce(existing());
      else {
        send.mockResolvedValueOnce(new Response(null, { status: 404 }));
        if (scenario === "conflict") {
          send
            .mockResolvedValueOnce(new Response(null, { status: 409 }))
            .mockResolvedValueOnce(existing());
        } else {
          send.mockResolvedValueOnce(
            Response.json({
              data: {
                id: "sub_test",
                status: "active",
                created: scenario === "older" ? 123 : input.generatedAt / 1000,
                utm_campaign:
                  scenario === "different campaign" ? "other" : session.id,
              },
            }),
          );
        }
      }
      send.mockResolvedValueOnce(new Response());
      const observed = vi.fn();
      await deliverWorkshop(
        { ...input, kind: "registered", marketing: true },
        config,
        send,
        observed,
      );
      expect(observed).toHaveBeenCalledTimes(1);
      expect(observed.mock.calls[0][0].status).toBe("active");
      expect(observed.mock.calls[0][0].created === true).toBe(expected);
    },
  );

  it("does not turn an invalid response or authorization error into an unsubscribed or missing address", async () => {
    for (const response of [
      Response.json({ data: { id: "sub_test", status: "unrecognized" } }),
      new Response(null, { status: 401 }),
    ]) {
      const send = vi.fn<typeof fetch>().mockResolvedValue(response);
      const result = await checkWorkshopSubscriber(input.email, config, send);
      expect(result.observation).toEqual({ at: expect.any(Number) });
      expect(send.mock.calls[0][1]?.method).toBe("GET");
      expect(send.mock.calls[0][1]?.redirect).toBe("error");
    }
  });

  it.each([
    ["attended", "aut_aaa"],
    ["no-show", "aut_bbb"],
  ] as const)("enrols only the configured %s journey", async (kind, id) => {
    const send = provider();
    await deliverWorkshop({ ...input, kind, marketing: true }, config, send);
    expect(JSON.parse(String(send.mock.calls[1][1]?.body)).tags).toEqual([
      "wmvp-live-" + kind,
      "wmvp-theme-" + session.theme,
      "wmvp-" + session.id + "-" + kind,
    ]);
    expect(send.mock.calls[2][0]).toContain("/automations/" + id + "/journeys");
    expect(JSON.parse(String(send.mock.calls[2][1]?.body))).toEqual({
      subscription_id: "sub_abc",
      trigger_data: {
        workshop_theme: input.theme,
        workshop_session_id: session.id,
        attendance: kind,
      },
    });
    await deliverWorkshop(
      { ...input, kind, marketing: true, sessionId: Q1_SESSIONS[1].id },
      config,
      send,
    );
    expect(send).toHaveBeenCalledTimes(5);
    expect(JSON.stringify(send.mock.calls)).not.toContain(input.registrationId);
  });

  it("allows recovery after a provider error without logging private data", async () => {
    const fail = async () => {
      throw Error(input.email);
    };
    await expect(deliverWorkshop(input, config, fail)).rejects.toThrow(
      /^Workshop delivery could not be verified$/,
    );
    await expect(
      deliverWorkshop(
        { ...input, kind: "attended", marketing: true },
        config,
        provider("pending"),
      ),
    ).rejects.toThrow();
  });
});

it("adds the private schedule to confirmations and reminders, never to calendar data", async () => {
  const send = provider();
  const accessKey = "workshop-guest-link-signing-test-value";
  for (const kind of ["confirmation", "reminder1"] as const) {
    await deliverWorkshop({ ...input, kind }, { ...config, accessKey }, send);
    const mail = JSON.parse(String(send.mock.calls.at(-1)?.[1]?.body));
    expect(mail.text).toContain("/api/live/my/access#");
    if (kind === "confirmation") {
      const href = load(mail.html)("a").last().attr("href")!;
      expect(href).toContain("/api/live/my/access#");
      expect(href).not.toContain(input.email);
      expect(mail.text).toContain(href);
      expect(
        Buffer.from(mail.attachments[0].content, "base64").toString(),
      ).not.toContain("/api/live/my");
    }
  }
});
