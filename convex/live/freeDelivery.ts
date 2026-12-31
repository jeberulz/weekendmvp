"use node";

import type { SubscriberObservation } from "./freeTables";
import { workshopCalendarFile } from "../../lib/live/calendar";
import type { NoticeKind } from "../../lib/live/workshop-notices";
import { guestLink } from "../../lib/live/guest-link";
import { confirmationEmail, noticeEmail } from "./freeConfirmation";

type Message = "confirmation" | Exclude<NoticeKind, "postponed">;
type Lifecycle = "registered" | "attended" | "no-show" | "cancelled";
type WorkshopDetails = {
  sessionId: string;
  title: string;
  agendaTitle?: string;
  startsAt: string;
  endsAt: string;
  revision: number;
  joinUrl: string;
};
export type WorkshopDelivery = WorkshopDetails & {
  kind: Message | Lifecycle;
  idempotencyKey: string;
  registrationId: string;
  theme: string;
  generatedAt: number;
  email: string;
  firstName?: string;
  timeZone?: string;
  additionalSessions?: WorkshopDetails[];
  replayUrl?: string;
  postponed?: boolean;
  marketing: boolean;
  subscriberAlreadyKnown?: boolean;
};

export type WorkshopDeliveryConfig = {
  accessKey?: string;
  resendKey?: string;
  from?: string;
  beehiivKey?: string;
  publicationId?: string;
  automations?: string;
};

function httpsOnly(url?: string) {
  if (!url || new URL(url).protocol !== "https:")
    throw new Error("Missing workshop access");
  return url;
}

function workshopTimes(
  session: WorkshopDetails,
  local?: string,
  compact = false,
) {
  const start = new Date(session.startsAt);
  const end = new Date(session.endsAt);
  const range = (timeZone: string) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone,
      dateStyle: "full",
      timeStyle: "short",
    }).formatRange(start, end);
  const uk = `${range("Europe/London")} UK time`;
  if (!local || local === "Europe/London") return { uk };
  try {
    // Only omit the second date if the whole event falls on the same day.
    // Keep the full range across midnight or when the guest is a day ahead.
    if (compact) {
      const londonDay = start.toLocaleDateString("en-GB", {
        timeZone: "Europe/London",
      });
      const localDay = new Intl.DateTimeFormat("en-GB", { timeZone: local });
      if (
        localDay.format(start) === londonDay &&
        localDay.format(end) === londonDay
      ) {
        const hours = new Intl.DateTimeFormat("en-GB", {
          timeZone: local,
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        })
          .formatRange(start, end)
          .replace(/:00\b/g, "")
          .replace(/\s*–\s*/g, "–")
          .replace(/\s+/g, " ");
        const city = local.split("/").at(-1)!.replaceAll("_", " ");
        return {
          uk,
          local: hours + " in " + (local.startsWith("Etc/") ? local : city),
        };
      }
    }
    return { uk, local: `${range(local)} (${local})` };
  } catch {
    // The sending runtime can have an older time-zone database than the form.
    return { uk };
  }
}

function bookingEmail(
  sessions: Parameters<typeof confirmationEmail>[0],
  firstName?: string,
  manage?: string,
) {
  const schedule = sessions
    .map((session) => {
      const { uk, local } = session.times;
      const summary = [session.title, uk, local].filter(Boolean).join("\n");
      return `${summary}\nJoin the workshop\n${httpsOnly(session.joinUrl)}`;
    })
    .join("\n\n");
  const note =
    sessions.length > 1
      ? "You can add all these dates to your calendar with the attached file.\n\n"
      : "";
  const details =
    "Bring your project idea, or follow along with John's example. If a replay is available, we’ll email you the link.";
  const { html, images, seriesSubject } = confirmationEmail(
    sessions,
    firstName,
    manage,
  );
  return {
    html,
    images,
    subject: seriesSubject ?? `You're registered | ${sessions[0].title}`,
    text: `Hi${firstName ? " " + firstName : ""},\n\n${note}${schedule}\n\n${details}\n\nJohn\nWeekend MVP${manage ? "\n\nMy workshops (private link)\n" + manage : ""}`,
  };
}

function workshopMail(
  w: WorkshopDelivery,
  kind: Message,
  from: string,
  accessKey?: string,
) {
  const manage =
    kind !== "cancel" && accessKey && accessKey.length >= 32
      ? guestLink(accessKey, w.registrationId, w.generatedAt)
      : undefined;
  const sessions =
    kind === "confirmation" ? [w, ...(w.additionalSessions ?? [])] : [w];
  sessions.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const multiple = sessions.length > 1;
  const timed = sessions.map((session) => ({
    ...session,
    times: workshopTimes(session, w.timeZone, kind !== "confirmation"),
  }));
  const content =
    kind === "confirmation"
      ? bookingEmail(timed, w.firstName, manage)
      : noticeEmail(
          timed[0],
          kind === "cancel"
            ? { kind: w.postponed ? "postponed" : "cancel" }
            : {
                kind,
                url: httpsOnly(kind === "replay" ? w.replayUrl : w.joinUrl),
                manage,
              },
          w.firstName,
        );
  const { images, ...message } = content;
  const mail = { from, to: [w.email], ...message };
  if (kind === "replay" || kind === "reminder1" || kind === "reminder24")
    return { ...mail, attachments: images };
  const organizer = from.match(/<([^>]+)>$/)?.[1] ?? from;
  const calendar = workshopCalendarFile(
    sessions.map((session) => ({
      ...session,
      generatedAt: w.generatedAt,
      invitation: multiple
        ? undefined
        : { organizer, attendee: w.email, cancel: kind === "cancel" },
    })),
    organizer,
  );
  const method = kind === "cancel" ? "CANCEL" : "REQUEST";
  return {
    ...mail,
    attachments: [
      {
        filename: "weekend-mvp.ics",
        content: btoa(
          String.fromCharCode(...new TextEncoder().encode(calendar)),
        ),
        content_type: `text/calendar; charset=utf-8${multiple ? "" : "; method=" + method}`,
      },
      ...images,
    ],
  };
}

type Subscriber = {
  id: string;
  status: "active" | "pending" | "inactive";
  created?: number;
  utm_campaign?: string;
};

async function readSubscriber(response: Response): Promise<Subscriber> {
  if (!response.ok) throw new Error("Beehiiv subscription unavailable");
  const data = (await response.json())?.data;
  if (typeof data?.id !== "string" || !data.id)
    throw new Error("Missing subscriber");
  const status =
    data.status === "validating"
      ? "pending"
      : ["unsubscribed", "bounced", "suppressed"].includes(data.status)
        ? "inactive"
        : data.status;
  if (!["active", "pending", "inactive"].includes(status)) {
    throw new Error("Unknown subscriber state");
  }
  return {
    id: data.id,
    status,
    created: data.created,
    utm_campaign: data.utm_campaign,
  };
}

function beehiiv(config: WorkshopDeliveryConfig, transport: typeof fetch) {
  if (!config.beehiivKey?.trim() || !config.publicationId?.trim()) return null;
  const base = `https://api.beehiiv.com/v2/publications/${encodeURIComponent(config.publicationId)}`;
  const request = (path: string, payload?: object) =>
    transport(base + path, {
      method: payload ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${config.beehiivKey}`,
        "Content-Type": "application/json",
      },
      body: payload ? JSON.stringify(payload) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
  return {
    request,
    lookup: (email: string) =>
      request("/subscriptions/by_email/" + encodeURIComponent(email)),
  };
}

// The admin refresh never enters the registration, tags or automation paths.
export async function checkWorkshopSubscriber(
  email: string,
  config: WorkshopDeliveryConfig,
  transport: typeof fetch = fetch,
): Promise<{ observation: SubscriberObservation; retryAfterMs?: number }> {
  const at = Date.now();
  const client = beehiiv(config, transport);
  if (!client) return { observation: { at } };
  try {
    const response = await client.lookup(email);
    if (response.status === 404)
      return { observation: { at, status: "missing" } };
    if (!response.ok) {
      if (
        response.status !== 429 &&
        response.status !== 408 &&
        response.status < 500
      )
        return { observation: { at } };
      const retry = response.headers.get("Retry-After");
      const wait =
        retry && !/^\d+$/.test(retry)
          ? Date.parse(retry) - at
          : Number(retry) * 1000;
      return { observation: { at }, retryAfterMs: Math.max(60_000, wait || 0) };
    }
    return {
      observation: { at, status: (await readSubscriber(response)).status },
    };
  } catch {
    // Never log subscriber addresses, provider payloads or credentials.
    return { observation: { at }, retryAfterMs: 60_000 };
  }
}

// Each API-triggered journey is scoped to one session and one attendance
// segment. A later workshop cannot overwrite a subscriber's earlier booking.
async function syncBeehiiv(
  w: WorkshopDelivery,
  kind: Lifecycle,
  config: WorkshopDeliveryConfig,
  transport: typeof fetch,
  observe?: (snapshot: SubscriberObservation) => void,
) {
  if (!w.marketing) return;
  const observation: SubscriberObservation = { at: Date.now() };
  const client = beehiiv(config, transport);
  if (!client) {
    observe?.(observation);
    throw new Error("Missing Beehiiv settings");
  }
  const { request, lookup } = client;
  let subscriber: Subscriber;
  try {
    let response = await lookup(w.email);
    let attemptedCreate = false;
    if (response.status === 404) {
      // Never re-create an address that disappeared during verification.
      if (kind !== "registered" || w.subscriberAlreadyKnown) {
        observation.status = "missing";
        return;
      }
      response = await request("/subscriptions", {
        email: w.email,
        reactivate_existing: false,
        double_opt_override: "off",
        send_welcome_email: false,
        utm_source: "weekendmvp",
        utm_medium: "website",
        utm_campaign: w.sessionId,
      });
      if (response.status === 409) response = await lookup(w.email);
      else attemptedCreate = true;
    }
    subscriber = await readSubscriber(response);
    observation.status = subscriber.status;
    // A 200 can also describe an existing address. Do not claim a new
    // subscriber from another campaign, an older account or an ambiguous
    // already-active result. A conflict is always resolved as an existing GET.
    if (attemptedCreate && subscriber.status !== "inactive") {
      const created = subscriber.created;
      const recent =
        typeof created === "number" &&
        created >= Math.floor(w.generatedAt / 1000);
      const matches = subscriber.utm_campaign === w.sessionId;
      observation.created =
        (!subscriber.utm_campaign || matches) &&
        (created === undefined || recent) &&
        (response.status === 201 || (matches && recent));
    }
  } finally {
    // Save the observed status even if address validation is still pending
    // or a later tag/journey fails and the delivery job must retry.
    observe?.(observation);
  }
  if (subscriber.status === "pending")
    throw new Error("Subscriber verification pending");
  if (subscriber.status !== "active") return;
  // Only registration can trigger the once-per-reader welcome. The other
  // tags are historical so someone can attend one date and miss another.
  const tags = [
    ...(kind === "registered" ? ["wmvp-live"] : []),
    ...(kind === "attended" || kind === "no-show" ? [`wmvp-live-${kind}`] : []),
    `wmvp-theme-${w.theme}`,
    `wmvp-${w.sessionId}-${kind}`,
  ];
  const tagged = await request(
    `/subscriptions/${encodeURIComponent(subscriber.id)}/tags`,
    { tags },
  );
  if (!tagged.ok) throw new Error("Workshop tag update failed");

  if (!(kind === "attended" || kind === "no-show") || !config.automations)
    return;
  const journeys = JSON.parse(config.automations);
  const automation = journeys?.[w.sessionId]?.[kind];
  if (!automation) return;
  if (typeof automation !== "string" || !/^aut_[a-f0-9-]+$/i.test(automation)) {
    throw new Error("Invalid workshop automation");
  }
  // Limited enrolment on the provider is required, including for a lost response.
  const enrolled = await request(`/automations/${automation}/journeys`, {
    subscription_id: subscriber.id,
    trigger_data: {
      workshop_session_id: w.sessionId,
      workshop_theme: w.theme,
      attendance: kind,
    },
  });
  if (!enrolled.ok) throw new Error("Workshop journey unavailable");
}

export async function deliverWorkshop(
  w: WorkshopDelivery,
  config: WorkshopDeliveryConfig,
  transport: typeof fetch = fetch,
  observe?: (snapshot: SubscriberObservation) => void,
): Promise<void> {
  // Never propagate provider responses or request URLs (including email) to job logs.
  try {
    if (
      w.kind === "registered" ||
      w.kind === "attended" ||
      w.kind === "no-show" ||
      w.kind === "cancelled"
    ) {
      return await syncBeehiiv(w, w.kind, config, transport, observe);
    }
    if (!config.resendKey || !config.from) throw new Error("Missing sender");
    const sent = await transport("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.resendKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `wmvp-live-${w.idempotencyKey}`,
      },
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify(
        workshopMail(w, w.kind, config.from, config.accessKey),
      ),
    });
    if (!sent.ok || typeof (await sent.json())?.id !== "string")
      throw new Error("Send failed");
  } catch {
    throw new Error("Workshop delivery could not be verified");
  }
}
