import { expect, test } from "vitest";
import { BUILD_ALONG, FREE_WEBINAR, NEXT_BUILD_ALONG } from "@/lib/live/config";
import { hubScheduleAt } from "@/lib/live/hub";
import { hydrotrailSession } from "@/lib/live/sessions";

const hydro = hydrotrailSession();
const urls = {
  lumaEventUrl: "",
  youtubeLiveUrl: "",
  youtubeReplayUrl: "https://www.youtube.com/watch?v=fixture",
};

test("free registration, live, private replay and public replay use the detail page boundaries", () => {
  const before = hubScheduleAt(FREE_WEBINAR.startAt - 1, urls, [hydro]);
  expect(before.events[0]).toMatchObject({ phase: "open", registration: "" });
  expect(before.archive).toHaveLength(0);
  expect(
    hubScheduleAt(FREE_WEBINAR.startAt, urls, [hydro]).events[0].phase,
  ).toBe("live");
  const replay = hubScheduleAt(FREE_WEBINAR.endAt, urls, [hydro]);
  expect(replay.events.map((e) => e.kind)).toEqual(["workshop"]);
  expect(replay.archive[0]).toMatchObject({
    registrantsOnly: true,
    replay: undefined,
  });
  expect(
    hubScheduleAt(FREE_WEBINAR.replayEndsAt, urls, [hydro]).archive[0].replay,
  ).toBe(urls.youtubeReplayUrl);
});

test("the workshop announcement ends without reopening the old seat pool", () => {
  const events = (now: number) => hubScheduleAt(now, urls, []).events;
  expect(events(BUILD_ALONG.endAt - 1)[0]).toMatchObject({
    kind: "workshop",
    phase: "live",
  });
  expect(events(BUILD_ALONG.endAt)[0]).toMatchObject({
    kind: "announcement",
    phase: "upcoming",
  });
  expect(events(NEXT_BUILD_ALONG.startAt)[0].phase).toBe("live");
  expect(events(NEXT_BUILD_ALONG.endAt)).toEqual([]);
});

test("additional sessions use their own links and respect status, date order and replay ownership", () => {
  const next = {
    ...hydro,
    id: "next",
    startsAt: "2027-01-02T16:00:00Z",
    endsAt: "2027-01-02T17:00:00Z",
  };
  const later = {
    ...next,
    id: "later",
    startsAt: "2027-01-09T16:00:00Z",
    endsAt: "2027-01-09T17:00:00Z",
  };
  const sessions = [
    later,
    ...(["draft", "postponed", "cancelled"] as const).map((status) => ({
      ...next,
      status,
    })),
    next,
    hydro,
  ];
  const { events, archive } = hubScheduleAt(
    NEXT_BUILD_ALONG.endAt,
    urls,
    sessions,
  );
  expect(events.map((e) => e.startAt)).toEqual([
    Date.parse(next.startsAt),
    Date.parse(later.startsAt),
  ]);
  expect(events[0]).toMatchObject({ registration: next.lumaUrl });
  expect(archive.map((item) => item.session.id)).toEqual([hydro.id]);
  const past = hubScheduleAt(Date.parse(later.endsAt), urls, sessions).archive;
  expect(past.map((item) => item.replay)).toEqual([
    undefined,
    undefined,
    urls.youtubeReplayUrl,
  ]);
});
