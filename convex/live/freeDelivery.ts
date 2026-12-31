"use node";

import type { SubscriberObservation } from "./freeTables";
import { workshopCalendarFile } from "../../lib/live/calendar";
import { guestLink } from "../../lib/live/guest-link";
import { confirmationEmail } from "./freeConfirmation";

type Message =
  | "confirmation"
  | "reminder24"
  | "reminder1"
  | "update"
  | "cancel"
  | "replay";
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

const subjects = {
  confirmation: "You're registered",
  reminder24: "Tomorrow",
  reminder1: "Starting in one hour",
  update: "Workshop details updated",
  cancel: "Workshop booking cancelled",
  replay: "Your workshop replay",
};

function httpsOnly(url?: string) {
  if (!url || new URL(url).protocol !== "https:")
    throw new Error("Missing workshop access");
  return url;
}

function workshopTimes(session: WorkshopDetails, local?: string) {
  const range = (timeZone: string) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone,
      dateStyle: "full",
      timeStyle: "short",
    }).formatRange(new Date(session.startsAt), new Date(session.endsAt));
  const uk = `${range("Europe/London")} UK time`;
  if (!local || local === "Europe/London") return { uk };
  try {
    return { uk, local: `${range(local)} (${local})` };
  } catch {
    // The sending runtime can have an older time-zone database than the form.
    return { uk };
  }
}

function workshopMail(w: WorkshopDelivery, kind: Message, from: string, accessKey?: string) {
  const manage = kind !== "cancel" && accessKey && accessKey.length >= 32
    ? guestLink(accessKey, w.registrationId, w.generatedAt) : undefined;
  const sessions =
    kind === "confirmation" ? [w, ...(w.additionalSessions ?? [])] : [w];
  sessions.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const multiple = sessions.length > 1;
  const timed = sessions.map((session) => ({
    ...session,
    times: workshopTimes(session, w.timeZone),
  }));
  const schedule = timed
    .map((session) => {
      const { uk, local } = session.times;
      const summary = [session.title, uk, local].filter(Boolean).join("\n");
      return kind === "cancel" || kind === "replay"
        ? summary
        : `${summary}\nJoin the workshop\n${httpsOnly(session.joinUrl)}`;
    })
    .join("\n\n");
  const postponed = kind === "cancel" && w.postponed;
  const cancellation = postponed
    ? "The previous date is cancelled. We’ll email you when a replacement date is confirmed."
    : "Your booking has been cancelled. We’ve stopped reminders for this workshop.";
  const details =
    kind === "cancel"
      ? cancellation
      : kind === "replay"
        ? `Watch the replay\n${httpsOnly(w.replayUrl)}`
        : `Bring your project idea, or follow along with John's example. If a replay is available, we’ll email you the link.`;
  const note = multiple
    ? "You can add all these dates to your calendar with the attached file.\n\n"
    : "";
  const confirmation =
    kind === "confirmation" ? confirmationEmail(timed, w.firstName, manage) : null;
  const mail = {
    from,
    to: [w.email],
    subject:
      confirmation?.seriesSubject ??
      `${postponed ? "Workshop postponed" : subjects[kind]} | ${w.title}`,
    ...(confirmation && { html: confirmation.html }),
    text: `Hi${w.firstName ? " " + w.firstName : ""},\n\n${note}${schedule}\n\n${details}\n\nJohn\nWeekend MVP${manage ? "\n\nMy workshops (private link)\n" + manage : ""}`,
  };
  if (kind === "replay" || kind === "reminder1" || kind === "reminder24")
    return mail;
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
      ...(confirmation?.images ?? []),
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
    if (!Object.hasOwn(subjects, w.kind)) {
      return await syncBeehiiv(
        w,
        w.kind as Lifecycle,
        config,
        transport,
        observe,
      );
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
      body: JSON.stringify(workshopMail(w, w.kind as Message, config.from, config.accessKey)),
    });
    if (!sent.ok || typeof (await sent.json())?.id !== "string")
      throw new Error("Send failed");
  } catch {
    throw new Error("Workshop delivery could not be verified");
  }
}
