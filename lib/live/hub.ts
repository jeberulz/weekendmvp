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
) {
  const events: HubEvent[] = [];
  const archive: PastBuild[] = [];

  for (const session of sessions) {
    if (session.status) continue; // Draft, postponed and cancelled sessions are never advertised.
    const startAt = Date.parse(session.startsAt);
    const endAt = Date.parse(session.endsAt);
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
  return { events, archive };
}
