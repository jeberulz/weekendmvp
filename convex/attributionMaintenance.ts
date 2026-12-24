import { v } from "convex/values";
import { referrerOrigin } from "../lib/signup-attribution";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type QueryCtx } from "./_generated/server";

const BATCH_SIZE = 100;
const SAMPLE_LIMIT = 10;
const cursorArg = v.union(v.string(), v.null());
const batchResult = v.object({
  dryRun: v.boolean(),
  scanned: v.number(),
  alreadyOrigin: v.number(),
  needsTrim: v.number(),
  trimmed: v.number(),
  unparseable: v.number(),
  isDone: v.boolean(),
  continueCursor: v.string(),
  sampleHosts: v.array(v.string()),
});

async function scanReferrers(
  db: QueryCtx["db"],
  cursor: string | null,
  patchReferrer?: (userId: Id<"users">, origin: string) => Promise<void>,
) {
  const { page, isDone, continueCursor } = await db.query("users").paginate({
    cursor,
    numItems: BATCH_SIZE,
    maximumRowsRead: BATCH_SIZE,
  });
  let alreadyOrigin = 0;
  let needsTrim = 0;
  let trimmed = 0;
  let unparseable = 0;
  const sampleHosts = new Set<string>();

  for (const { _id, firstReferrer } of page) {
    if (firstReferrer === undefined) continue;

    const origin = referrerOrigin(firstReferrer);
    if (origin === undefined) {
      unparseable += 1;
      continue;
    }
    if (firstReferrer === origin) {
      alreadyOrigin += 1;
      continue;
    }

    needsTrim += 1;
    if (sampleHosts.size < SAMPLE_LIMIT) sampleHosts.add(new URL(origin).hostname);
    if (patchReferrer) {
      await patchReferrer(_id, origin);
      trimmed += 1;
    }
  }

  return {
    dryRun: patchReferrer === undefined,
    scanned: page.length,
    alreadyOrigin,
    needsTrim,
    trimmed,
    unparseable,
    isDone,
    continueCursor,
    sampleHosts: [...sampleHosts],
  };
}

export const previewTrimReferrers = internalQuery({
  args: { cursor: v.optional(cursorArg) },
  returns: batchResult,
  handler: (ctx, { cursor }) => scanReferrers(ctx.db, cursor ?? null),
});

export const trimReferrers = internalMutation({
  args: { cursor: v.optional(cursorArg), dryRun: v.optional(v.boolean()) },
  returns: batchResult,
  handler: (ctx, { cursor, dryRun }) =>
    scanReferrers(ctx.db, cursor ?? null, dryRun === false
      ? (userId, origin) => ctx.db.patch("users", userId, { firstReferrer: origin })
      : undefined),
});
