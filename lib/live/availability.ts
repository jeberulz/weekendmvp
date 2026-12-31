import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { fetchAction, fetchQuery } from "convex/nextjs";
import { api } from "@/convex/_generated/api";
import { Q1_SESSIONS } from "./q1";

export type WorkshopAvailability = Record<
  string,
  {
    status: "announced" | "open" | "full" | "closed" | "cancelled" | "postponed";
    revision: number;
    startsAt: number;
    endsAt: number;
    registrationClosesAt: number;
  }
>;

// Explicit loopback fixture for browser QA. Refuse a misconfigured fixture rather
// than letting the request fall through to real Convex or the delivery queue.
export function workshopFixture(host: string | null): WorkshopAvailability | null {
  if (process.env.WMVP_LIVE_FIXTURES !== "1") return null;
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.VERCEL ||
    !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host || "")
  ) {
    throw new Error("Workshop fixtures require a local development server");
  }
  return Object.fromEntries(
    Q1_SESSIONS.map((item) => [
      item.id,
      {
        revision: 1,
        status: "open",
        startsAt: Date.parse(item.startsAt),
        endsAt: Date.parse(item.endsAt),
        registrationClosesAt: Date.parse(item.endsAt),
      },
    ]),
  );
}

type ScheduleAvailability = Record<
  string,
  | WorkshopAvailability[string]
  | { status: "hidden" }
  | { status: "announced"; startsAt: number; endsAt: number }
>;

export async function readWorkshopAvailability(): Promise<ScheduleAvailability> {
  if (process.env.WMVP_LIVE_FIXTURES === "1") {
    return workshopFixture((await headers()).get("host")) ?? {};
  }
  const key = process.env.LIVE_REGISTER_SECRET;
  if (!key) {
    if (!process.env.NEXT_PUBLIC_CONVEX_URL) return {};
    const dates = await fetchQuery(api.live.freeBooking.announcements, {});
    const schedule: ScheduleAvailability = {};
    for (const { id } of Q1_SESSIONS) {
      const date = dates[id];
      schedule[id] = date
        ? { status: "announced", startsAt: date.startsAt, endsAt: date.endsAt }
        : { status: "hidden" };
    }
    return schedule;
  }
  if (key.length < 32) throw new Error("Workshop booking not configured");
  return signedAvailability(key);
}

function signedAvailability(key: string) {
  return fetchAction(api.live.freeBridge.availability, {
    signature: createHmac("sha256", key).update("availability").digest("base64url"),
  });
}

// An enabled Convex deployment alone cannot prove that the website can
// register guests. Exercise the same read-only signature check as /live.
export async function workshopConnection() {
  const key = process.env.LIVE_REGISTER_SECRET;
  if (!key || key.length < 32) return "missing" as const;
  try {
    await signedAvailability(key);
    return "connected" as const;
  } catch {
    return "unverified" as const;
  }
}
