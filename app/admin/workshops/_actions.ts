"use server";

import { convexAuthNextjsToken } from "@convex-dev/auth/nextjs/server";
import { fetchAction, fetchMutation } from "convex/nextjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { api } from "@/convex/_generated/api";
import { assertEditorialRoutesEnabled } from "@/lib/editorial/runtime/route-guard";
import { workshopConnection } from "@/lib/live/availability";
import { Q1_SESSIONS } from "@/lib/live/q1";
import type { LumaCommand } from "@/lib/live/luma";
import type { AdminCommand, AdminResult } from "@/lib/live/workshop-admin";

const sessionId = z
  .string()
  .refine((value) => Q1_SESSIONS.some((item) => item.id === value));
const id = z.string().regex(/^[a-z0-9]{10,64}$/);
const url = z
  .string()
  .max(2048)
  .pipe(z.url({ protocol: /^https$/ }));
const instant = z.number().int().positive();
const command = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("configure"),
    sessionId,
    expectedRevision: z.number().int().nonnegative(),
    status: z.enum(["announced", "open", "closed", "postponed", "cancelled"]),
    capacity: z.number().int().min(1).max(150).optional(),
    room: url.optional(),
    startsAt: instant.optional(),
    registrationClosesAt: instant.optional(),
  }),
  z.strictObject({
    kind: z.literal("attendance"),
    sessionId,
    entries: z
      .array(z.strictObject({ registrationId: id, attended: z.boolean() }))
      .min(1)
      .max(150),
  }),
  z.strictObject({ kind: z.literal("cancelRegistration"), registrationId: id }),
  z.strictObject({ kind: z.literal("shareReplay"), sessionId, recording: url }),
  z.strictObject({ kind: z.literal("retry"), jobId: id }),
]);

const invalid = {
  ok: false,
  message: "Check the workshop details and try again.",
} as const;
const unavailable = {
  ok: false,
  message:
    "Couldn’t verify the change. Refresh the dashboard before trying again.",
} as const;

export async function manageWorkshop(
  input: AdminCommand,
): Promise<AdminResult> {
  assertEditorialRoutesEnabled();
  const token = await convexAuthNextjsToken();
  if (!token) return unavailable;
  const parsed = command.safeParse(input);
  if (!parsed.success) return invalid;
  try {
    if (
      parsed.data.kind === "configure" &&
      parsed.data.status === "open" &&
      (await workshopConnection()) !== "connected"
    ) {
      return { ok: false, message: "Check the website connection before opening registration." };
    }
    // Convex validates the ID table and checks the live admin binding in the
    // same transaction as the operation. No caller-provided identity is used.
    const result = await fetchMutation(
      api.live.freeAdmin.manage,
      { command: parsed.data as AdminCommand },
      { token },
    );
    if (!result.ok) return result;
    revalidatePath("/admin/workshops");
    return { ok: true };
  } catch {
    // Backend exceptions can contain private arguments. Keep those off the page.
    return unavailable;
  }
}

export async function refreshSubscribers(input: string): Promise<AdminResult> {
  assertEditorialRoutesEnabled();
  const token = await convexAuthNextjsToken();
  if (!token) return unavailable;
  if (!sessionId.safeParse(input).success) return invalid;
  try {
    const result = await fetchMutation(
      api.live.freeSubscribers.refresh,
      { sessionId: input },
      { token },
    );
    if (result.retryAfterMs > 0) {
      return {
        ok: false,
        message: `A refresh was recently requested. Try again in ${Math.ceil(result.retryAfterMs / 1000)} seconds.`,
      };
    }
    if (!result.queued)
      return {
        ok: false,
        message: "No newsletter requests to check for this date.",
      };
    return { ok: true };
  } catch {
    return {
      ok: false,
      message:
        "Couldn’t start the subscriber check. Verify the Beehiiv connection and refresh the dashboard.",
    };
  }
}

export async function manageLuma(command: LumaCommand): Promise<AdminResult> {
  assertEditorialRoutesEnabled();
  const token = await convexAuthNextjsToken();
  if (!token) return unavailable;
  try {
    const result = await fetchAction(
      api.live.luma.manage,
      { command },
      { token },
    );
    revalidatePath("/admin/workshops");
    return result;
  } catch {
    return unavailable;
  }
}
