import { describe, expect, it, vi } from "vitest";
import {
  checkWorkshopSubscriber,
  deliverWorkshop,
  type WorkshopDelivery,
} from "@/convex/live/freeDelivery";
import { workshopCalendar, workshopCalendarFile } from "@/lib/live/calendar";
import { Q1_SESSIONS } from "@/lib/live/q1";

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
    expect(mail.attachments).toHaveLength(1);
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
    expect(String(send.mock.calls[2][1]?.body)).toContain("/replay");
    expect(String(send.mock.calls[2][1]?.body)).not.toContain(input.joinUrl);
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
