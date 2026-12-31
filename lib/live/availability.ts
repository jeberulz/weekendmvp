import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { fetchAction } from "convex/nextjs";
import { api } from "@/convex/_generated/api";
import { Q1_SESSIONS } from "./q1";

export type WorkshopAvailability = Record<
  string,
  {
    status: "open" | "full" | "closed" | "cancelled" | "postponed";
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

export async function readWorkshopAvailability(): Promise<WorkshopAvailability> {
  if (process.env.WMVP_LIVE_FIXTURES === "1") {
    return workshopFixture((await headers()).get("host")) ?? {};
  }
  const key = process.env.LIVE_REGISTER_SECRET;
  if (!key) return {};
  if (key.length < 32) throw new Error("Workshop booking not configured");
  return fetchAction(api.live.freeBridge.availability, {
    signature: createHmac("sha256", key).update("availability").digest("base64url"),
  });
}
