// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import {
  workshopMetrics,
  workshopState,
  type AdminGuest,
  type AdminWorkshop,
  type WorkshopData,
} from "@/lib/live/workshop-admin";
import { Q1_SESSIONS } from "@/lib/live/q1";
import {
  manageWorkshop,
  refreshSubscribers,
} from "@/app/admin/workshops/_actions";

const backend = vi.hoisted(() => ({
  token: vi.fn(),
  mutate: vi.fn(),
  signedRead: vi.fn(),
  revalidate: vi.fn(),
}));
vi.mock("@convex-dev/auth/nextjs/server", () => ({
  convexAuthNextjsToken: backend.token,
}));
vi.mock("convex/nextjs", () => ({ fetchMutation: backend.mutate, fetchAction: backend.signedRead }));
vi.mock("next/cache", () => ({ revalidatePath: backend.revalidate }));

const asOf = Date.parse("2027-03-30T13:00Z");
const sessionId = Q1_SESSIONS[0].id;
const guest: AdminGuest = {
  email: "person@example.test",
  registrationId: "guest0000001" as Id<"free_registrations">,
  confirmedAt: Date.parse("2027-03-28T23:15:00Z"),
  marketing: true,
};
const room: AdminWorkshop = {
  sessionId,
  title: "Example",
  theme: "claude-projects",
  status: "open",
  capacity: 2,
  guests: [],
  revision: 1,
  startsAt: asOf + 100,
  endsAt: asOf + 200,
  registrationClosesAt: asOf + 150,
  hasReplay: false,
};
const series: WorkshopData = {
  asOf,
  bookingReady: true,
  beehiivReady: true,
  sessions: [room],
  failed: [],
};

describe("Workshop decisions", () => {
  it("groups repeat guests, attributes first source, respects UK days and counts actual Beehiiv status", () => {
    const result = workshopMetrics({
      ...series,
      sessions: [
        {
          ...room,
          guests: [
            {
              ...guest,
              email: "PERSON@example.test",
              confirmedAt: asOf,
              source: "site",
              attended: true,
              beehiivStatus: "active",
              beehiivCheckedAt: asOf,
            },
            {
              ...guest,
              email: "new@example.test",
              beehiivStatus: "pending",
              beehiivCheckedAt: asOf,
            },
          ],
        },
        {
          ...room,
          status: "closed",
          guests: [
            {
              ...guest,
              source: "google",
              attended: false,
              beehiivStatus: "pending",
              beehiivCheckedAt: asOf - 500,
              beehiivCreated: true,
            },
            {
              ...guest,
              email: "declined@example.test",
              marketing: false,
              confirmedAt: asOf - 10 * 86400000,
            },
          ],
        },
        {
          ...room,
          status: "cancelled",
          guests: [{ ...guest, email: "cancelled@example.test" }],
        },
      ],
    });
    expect(result).toMatchObject({
      confirmed: 4,
      uniquePeople: 3,
      repeatPeople: 1,
      weekSignups: 2,
      attendanceRate: 50,
      attended: 1,
      noShow: 1,
      unknown: 2,
      activeSubscribers: 1,
      newSubscribers: 1,
      pendingSubscribers: 1,
      optedIn: 2,
      failedSync: 0,
    });
    expect(result.trend).toHaveLength(7);
    expect(result.trend.at(-2)).toEqual({ day: "2027-03-29", people: 2 });
    expect(result.sources).toEqual([
      { source: "Unattributed", people: 2, attendees: 0 },
      { source: "google", people: 1, attendees: 1 },
    ]);
  });

  it("credits Luma only for first-source people and verified subscriber growth", () => {
    const signup = { ...guest, source: "luma", beehiivCreated: true };
    const result = workshopMetrics({
      ...series,
      sessions: [
        { ...room, guests: [signup, { ...guest, email: "other@example.test", source: "google" }] },
        { ...room, guests: [
          { ...signup, source: "site", confirmedAt: asOf, attended: true, beehiivCheckedAt: asOf, beehiivStatus: "active" },
          { ...guest, source: "luma", email: "other@example.test", confirmedAt: asOf },
        ] },
      ],
    });
    expect(result.lumaReferrals).toEqual({ people: 1, seats: 2, attended: 1, newSubscribers: 1 });
  });

  it("does not report an unknown or inactive reader as newsletter growth", () => {
    const metrics = workshopMetrics({
      ...series,
      sessions: [
        {
          ...room,
          guests: [
            { ...guest, beehiivFailedAt: asOf },
            {
              ...guest,
              email: "prior@example.test",
              beehiivCreated: true,
              beehiivStatus: "inactive",
              beehiivCheckedAt: asOf,
            },
            {
              ...guest,
              email: "existing@example.test",
              beehiivStatus: "active",
              beehiivCheckedAt: asOf,
            },
          ],
        },
      ],
    });
    expect(metrics).toMatchObject({
      failedSync: 1,
      activeSubscribers: 1,
      newSubscribers: 0,
      attendanceRate: null,
    });
  });

  it("explains full, cutoff and end boundaries without overriding a postponement", () => {
    expect(workshopState(room, asOf)).toBe("open");
    expect(workshopState({ ...room, capacity: 1, guests: [guest] }, asOf)).toBe(
      "full",
    );
    expect(workshopState(room, room.registrationClosesAt)).toBe("closed");
    expect(workshopState(room, room.endsAt)).toBe("ended");
    expect(workshopState({ ...room, status: "postponed" }, room.endsAt)).toBe(
      "postponed",
    );
  });
});

describe("Workshop server actions", () => {
  const command = {
    kind: "configure",
    sessionId,
    expectedRevision: 1,
    status: "closed",
  } as const;
  beforeEach(() => {
    vi.resetAllMocks();
    backend.token.mockResolvedValue("test-admin-token");
  });

  it("requires a working site connection to open dates and never passes the key to Convex", async () => {
    const open = { ...command, status: "open" } as const;
    const key = "registration-secret-for-test-only-12345";
    try {
      vi.stubEnv("LIVE_REGISTER_SECRET", "");
      expect((await manageWorkshop(open)).ok).toBe(false);
      expect(backend.signedRead).not.toHaveBeenCalled();
      vi.stubEnv("LIVE_REGISTER_SECRET", key);
      backend.signedRead.mockRejectedValueOnce(new Error(key)).mockResolvedValueOnce({});
      const blocked = await manageWorkshop(open);
      expect(blocked.ok).toBe(false);
      expect(JSON.stringify(blocked)).not.toContain(key);
      expect(backend.mutate).not.toHaveBeenCalled();
      backend.mutate.mockResolvedValueOnce({ ok: true });
      expect((await manageWorkshop(open)).ok).toBe(true);
      expect(backend.signedRead.mock.calls[1][1]).toEqual({signature: expect.any(String)});
      expect(backend.signedRead.mock.calls[1][1].signature).not.toBe(key);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("stops unsigned requests, unknown intent and untrusted fields before forwarding", async () => {
    backend.token.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    expect((await manageWorkshop(command)).ok).toBe(false);
    expect((await refreshSubscribers(sessionId)).ok).toBe(false);
    expect(
      (await manageWorkshop({ ...command, room: "http://example.test" })).ok,
    ).toBe(false);
    expect((await manageWorkshop({ ...command, capacity: 151 })).ok).toBe(
      false,
    );
    expect((await refreshSubscribers("not-a-room")).ok).toBe(false);
    expect(backend.mutate).not.toHaveBeenCalled();
  });

  it("forwards the session token and avoids leaking provider errors or recording links", async () => {
    backend.mutate
      .mockResolvedValueOnce({ ok: true })
      .mockRejectedValueOnce(new Error("private.example.test"));
    expect(await manageWorkshop(command)).toEqual({ ok: true });
    expect(backend.mutate.mock.calls[0].slice(1)).toEqual([
      { command },
      { token: "test-admin-token" },
    ]);
    expect(backend.revalidate).toHaveBeenCalledWith("/admin/workshops");
    const failed = await manageWorkshop({
      kind: "shareReplay",
      sessionId,
      recording: "https://private.example.test/replay",
    });
    expect(failed.ok).toBe(false);
    expect(JSON.stringify(failed)).not.toContain("private.example.test");
  });
  it("keeps refresh results distinct from completed subscription checks", async () => {
    backend.mutate
      .mockResolvedValueOnce({ queued: 5, retryAfterMs: 0 })
      .mockResolvedValueOnce({ queued: 0, retryAfterMs: 5000 });
    expect((await refreshSubscribers(sessionId)).ok).toBe(true);
    expect(await refreshSubscribers(sessionId)).toMatchObject({
      ok: false,
      message: expect.stringContaining("5 seconds"),
    });
  });
});
