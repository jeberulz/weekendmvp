import type { LiveFaqItem } from "@/components/live/LiveFaq";
import type { LiveHubBlock } from "@/lib/landing/read-live-hub";
import { liveHubText, timeLabel } from "@/lib/landing/live-hub-schedule";
import {
  BUILD_ALONG,
  FREE_WEBINAR,
  LIVE_ASSETS,
  NEXT_SESSION_CHECKOUT_ENABLED,
  SALES_OPEN_AT,
} from "@/lib/live/config";
import type { HubEvent } from "@/lib/live/hub";
import { livePriceAt } from "@/lib/live/pricing";
import { seatsLine, type SeatsInfo } from "@/lib/live/seats";

export const LIVE_HUB_PATH = "/live";
export const FREE_HUB_HREF = "/live/48-hours";
export const PAID_HUB_HREF = "/live/build-along";
export const STARTER_KIT_HREF = "/starter-kit";

export function hostBody(text: string): string {
  return LIVE_ASSETS.hostEveningsConfirmed
    ? `I build Weekend MVP around a full-time job, on evenings and Saturdays. ${text}`
    : text;
}

const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function sessionDate(ms: number) {
  return date.format(ms);
}

export function eventTime(event: HubEvent) {
  return `${sessionDate(event.startAt)} · ${timeLabel(event.startAt)}–${timeLabel(event.endAt)} GMT`;
}

export type HubAction = {
  href: string;
  label: string;
  external?: boolean;
  luma?: boolean;
};
export type SessionCardData = {
  event: HubEvent;
  title: string;
  status: string;
  detail: string;
  action?: HubAction;
};

export function sessionCard(
  event: HubEvent,
  now: number,
  seats: SeatsInfo,
): SessionCardData {
  if (event.kind === "webinar") {
    const { session, registration, stream } = event;
    const hasOutline = session.id === FREE_WEBINAR.sessionId;
    const live = event.phase === "live";
    let action: HubAction | undefined;
    if (live && stream) {
      action = { href: stream, label: "Watch live on YouTube", external: true };
    } else if (hasOutline) {
      action = {
        href: FREE_HUB_HREF,
        label:
          !live && registration ? "Save my free seat" : "See webinar details",
      };
    } else if (registration && !live) {
      action = { href: registration, label: "Save my free seat", luma: true };
    }
    return {
      event,
      title: session.ideaName,
      status: live
        ? "Live now"
        : registration
          ? "Registration open"
          : "Registration coming soon",
      detail: `Watch John build ${session.oneLiner}${session.tool ? " with " + session.tool : ""}.`,
      action,
    };
  }

  const base = { event, title: BUILD_ALONG.title };
  const action = { href: PAID_HUB_HREF, label: "See the build-along" };
  if (event.kind === "announcement") {
    const live = event.phase === "live";
    return {
      ...base,
      status: live ? "In progress" : "Date announced",
      detail: "Bring one idea and build your first screen with John on Zoom.",
      action: !live && NEXT_SESSION_CHECKOUT_ENABLED ? action : undefined,
    };
  }

  const price = livePriceAt(now);
  const preSale = event.phase === "pre_sale";
  const soldOut = !preSale && seats.soldOut;
  return {
    ...base,
    status: preSale
      ? `Tickets open ${sessionDate(SALES_OPEN_AT)}`
      : soldOut
        ? "Sold out"
        : event.phase === "live"
          ? "Live now"
          : "On sale",
    detail: soldOut
      ? "All seats are taken. Ticket holders will receive the replay by email."
      : `${price.priceLine} USD · ${preSale ? seats.total + " seats." : seatsLine(seats)} Replay included.`,
    action: preSale || soldOut ? undefined : action,
  };
}

export function hubFaqItems(
  copy: LiveHubBlock<"faq">,
  events: HubEvent[],
): LiveFaqItem[] {
  const workshop = events.find(
    (event) => event.kind !== "webinar" && event.phase !== "live",
  );
  const times = events.map(
    (event) =>
      `${event.kind === "webinar" ? event.session.ideaName : "Build-along"} · ${eventTime(event)}.`,
  );
  return copy.items.map(({ value }) => ({
    question: value.question,
    answer: liveHubText(
      value.answer
        .replaceAll(
          "{sessionTimes}",
          times.join(" ") || "We’ll post times here when the next date is set.",
        )
        .replaceAll(
          "{nextBuildAlongLabel}",
          workshop ? eventTime(workshop) : "yet to be scheduled",
        ),
    ),
  }));
}
