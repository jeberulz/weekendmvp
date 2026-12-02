"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { assertEditorialRoutesEnabled } from "@/lib/editorial/runtime/route-guard";
import { broadcastFailure, resolveBroadcastBackend, type BroadcastResult } from "@/lib/notifications/admin-server";
import { BODY_MAX, BROADCAST_CATEGORIES, HREF_MAX, LINK_LABEL_MAX, TITLE_MAX } from "@/lib/notifications/contracts";

/*
 * WP119-S2. The broadcast console's writes. Each action checks the shape of
 * its input, resolves the backend for this request (refusing anyone the
 * server cannot vouch for) and passes the call on. Convex re-checks the super
 * admin and every content rule; nothing here decides access.
 */

const PATH = "/admin/notifications";

const messageIdSchema = z.string().regex(/^[a-z0-9]{10,64}$/);

const draftSchema = z.strictObject({
  messageId: messageIdSchema.nullable(),
  category: z.enum(BROADCAST_CATEGORIES),
  // Generous ceilings: the shared contract trims and gives the precise message.
  title: z.string().max(TITLE_MAX * 4),
  body: z.string().max(BODY_MAX * 2),
  href: z.string().max(HREF_MAX * 2).nullable(),
  linkLabel: z.string().max(LINK_LABEL_MAX * 4).nullable(),
});

export async function saveBroadcastDraftAction(
  input: z.input<typeof draftSchema>,
): Promise<BroadcastResult<{ messageId: string; updatedAt: number }>> {
  assertEditorialRoutesEnabled();
  const parsed = draftSchema.safeParse(input);
  if (!parsed.success) return broadcastFailure("INVALID_DRAFT");
  const backend = await resolveBroadcastBackend();
  if (!backend) return broadcastFailure("FORBIDDEN");
  const result = await backend.saveDraft(parsed.data);
  if (result.ok) revalidatePath(PATH);
  return result;
}

const publishSchema = z.strictObject({ messageId: messageIdSchema, expectedUpdatedAt: z.number().int().nonnegative() });

export async function publishBroadcastAction(input: z.input<typeof publishSchema>): Promise<BroadcastResult<{ publishedAt: number }>> {
  assertEditorialRoutesEnabled();
  const parsed = publishSchema.safeParse(input);
  if (!parsed.success) return broadcastFailure("NOT_FOUND");
  const backend = await resolveBroadcastBackend();
  if (!backend) return broadcastFailure("FORBIDDEN");
  const result = await backend.publish(parsed.data.messageId, parsed.data.expectedUpdatedAt);
  revalidatePath(PATH);
  return result;
}

const idSchema = z.strictObject({ messageId: messageIdSchema });

export async function withdrawBroadcastAction(input: z.input<typeof idSchema>): Promise<BroadcastResult<null>> {
  assertEditorialRoutesEnabled();
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return broadcastFailure("NOT_FOUND");
  const backend = await resolveBroadcastBackend();
  if (!backend) return broadcastFailure("FORBIDDEN");
  const result = await backend.withdraw(parsed.data.messageId);
  revalidatePath(PATH);
  return result;
}

export async function deleteBroadcastDraftAction(input: z.input<typeof idSchema>): Promise<BroadcastResult<null>> {
  assertEditorialRoutesEnabled();
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return broadcastFailure("NOT_FOUND");
  const backend = await resolveBroadcastBackend();
  if (!backend) return broadcastFailure("FORBIDDEN");
  const result = await backend.deleteDraft(parsed.data.messageId);
  revalidatePath(PATH);
  return result;
}
