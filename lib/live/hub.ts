import type { readWorkshopAvailability } from "./availability";
import type { WorkshopTheme } from "./q1";
import {
  BUILD_ALONG,
  FREE_WEBINAR,
  NEXT_BUILD_ALONG,
  liveUrls,
} from "./config";
import { buildAlongPhase, freeWebinarPhase } from "./schedule";
import {
  listLiveSessions,
  sessionWatchUrl,
  type LiveSession,
} from "./sessions";

/** The follow-up workshop is an announcement, with no access to the first seat pool. */
export function followUpPhase(now: number) {
  if (now < NEXT_BUILD_ALONG.startAt) return "upcoming";
  if (now < NEXT_BUILD_ALONG.endAt) return "live";
  return "ended";
}

type Availability = Awaited<ReturnType<typeof readWorkshopAvailability>>;
export type WorkshopCard = {
  id: string;
  theme: WorkshopTheme;
  revision: number;
  startsAt: number;
  endsAt: number;
  title: string;
  outcome: string;
  prerequisites: string;
};

export type Announcement = Omit<WorkshopCard, "revision" | "prerequisites">;

export type HubEvent = {
  startAt: number;
  endAt: number;
} & (
  | {
      kind: "webinar";
      session: LiveSession;
      phase: "open" | "live";
      registration?: string;
      stream?: string;
    }
  | { kind: "workshop"; phase: "pre_sale" | "on_sale" | "live" }
  | { kind: "announcement"; phase: "upcoming" | "live" }
);

export type PastBuild = {
  session: LiveSession;
  startAt: number;
  registrantsOnly: boolean;
  replay?: string;
};

export function publicReplay(
  session: LiveSession,
  urls: ReturnType<typeof liveUrls>,
) {
  if (session.youtubeId) return sessionWatchUrl(session.youtubeId);
  return session.id === FREE_WEBINAR.sessionId
    ? urls.youtubeReplayUrl
    : undefined;
}

/** Use the exact event boundaries of the booking pages, without the stream discovery buffer. */
export function hubScheduleAt(
  now: number,
  urls = liveUrls(),
  sessions = listLiveSessions(),
  availability: Availability = {},
) {
  const events: HubEvent[] = [];
  const archive: PastBuild[] = [];

  const bookable: WorkshopCard[] = [];
  const announced: Announcement[] = [];
  const unavailable: Record<
    string,
    "cancelled" | "postponed" | "full" | "closed" | "ended"
  > = {};
  let nextRefreshAt: number | null = null;

  for (const session of sessions) {
    if (session.status) continue;
    const booking = session.theme ? availability[session.id] : undefined;
    if (booking?.status === "hidden") continue;
    // Saving the room can change the time without making the date bookable.
    if (booking?.status === "announced" || (session.theme && !booking)) {
      const startsAt = booking?.startsAt ?? Date.parse(session.startsAt);
      if (session.theme && session.announced && startsAt > now) {
        announced.push({
          id: session.id,
          theme: session.theme,
          title: session.title,
          startsAt,
          endsAt: booking?.endsAt ?? Date.parse(session.endsAt),
          outcome: session.outcome ?? session.oneLiner,
        });
        nextRefreshAt = Math.min(nextRefreshAt ?? startsAt, startsAt);
      }
      continue;
    }
    if (booking?.status === "cancelled" || booking?.status === "postponed") {
      unavailable[session.id] = booking.status;
      continue;
    }
    const startAt = booking?.startsAt ?? Date.parse(session.startsAt);
    const endAt = booking?.endsAt ?? Date.parse(session.endsAt);
    if (booking && session.theme) {
      const cutoff = Math.min(booking.registrationClosesAt, endAt);
      for (const instant of [cutoff, startAt, endAt]) {
        if (
          instant > now &&
          (nextRefreshAt === null || instant < nextRefreshAt)
        ) {
          nextRefreshAt = instant;
        }
      }
      if (booking.status === "open" && now < cutoff) {
        bookable.push({
          id: session.id,
          theme: session.theme,
          title: session.title,
          startsAt: startAt,
          endsAt: endAt,
          revision: booking.revision,
          outcome: session.outcome ?? session.oneLiner,
          prerequisites: session.prerequisites ?? "",
        });
      } else {
        unavailable[session.id] =
          now >= endAt
            ? "ended"
            : booking.status === "full" && now < cutoff
              ? "full"
              : "closed";
      }
    }
    const featured = session.id === FREE_WEBINAR.sessionId;
    if (now >= endAt) {
      const registrantsOnly = featured && freeWebinarPhase(now) === "replay";
      archive.push({
        session,
        startAt,
        registrantsOnly,
        replay: registrantsOnly ? undefined : publicReplay(session, urls),
      });
    } else {
      events.push({
        kind: "webinar",
        session,
        startAt,
        endAt,
        phase: now < startAt ? "open" : "live",
        // The existing detail page registers through its environment-configured Luma link.
        registration: featured ? urls.lumaEventUrl : session.lumaUrl,
        stream: featured ? urls.youtubeLiveUrl : session.youtubeLiveUrl,
      });
    }
  }

  const phase = buildAlongPhase(now);
  const followUp = followUpPhase(now);
  if (phase !== "ended") {
    events.push({
      kind: "workshop",
      phase,
      startAt: BUILD_ALONG.startAt,
      endAt: BUILD_ALONG.endAt,
    });
  } else if (followUp !== "ended") {
    events.push({
      kind: "announcement",
      phase: followUp,
      startAt: NEXT_BUILD_ALONG.startAt,
      endAt: NEXT_BUILD_ALONG.endAt,
    });
  }

  events.sort((a, b) => a.startAt - b.startAt);
  archive.sort((a, b) => b.startAt - a.startAt);
  bookable.sort((a, b) => a.startsAt - b.startsAt);
  announced.sort((a, b) => a.startsAt - b.startsAt);
  return { events, archive, bookable, announced, unavailable, nextRefreshAt };
}
