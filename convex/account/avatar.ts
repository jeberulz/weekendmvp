import { HOUR, RateLimiter } from "@convex-dev/rate-limiter";
import { ConvexError, v } from "convex/values";
import {
  AVATAR_MAX_BYTES,
  AVATAR_UPLOADS_PER_HOUR,
  googleAvatarUrl,
  sniffAvatarMime,
  type AvatarSource,
} from "../../lib/account/avatar";
import { components, internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import {
  action,
  internalMutation,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "../_generated/server";
import {
  requireCurrentPlatformUser,
  requireCurrentPlatformUserForMutation,
} from "../platform/authz";

/**
 * WP118: the member's profile avatar. Every function acts on the caller's own
 * account, read from the session; none takes a user id.
 */

export const AVATAR_ERROR = {
  empty: "AVATAR_EMPTY",
  tooLarge: "AVATAR_TOO_LARGE",
  unsupported: "AVATAR_UNSUPPORTED_TYPE",
  noGooglePhoto: "AVATAR_NO_GOOGLE_PHOTO",
} as const;

const limiter = new RateLimiter(components.rateLimiter, {
  avatarUpload: { kind: "fixed window", rate: AVATAR_UPLOADS_PER_HOUR, period: HOUR },
});

const avatarSource = v.union(v.literal("upload"), v.literal("google"), v.literal("none"));

const avatarView = v.object({
  source: avatarSource,
  /** What to show, or null for the placeholder. */
  url: v.union(v.string(), v.null()),
  /** True when the last Google sign-in left a photo that can be used. */
  googleAvailable: v.boolean(),
});

async function avatarRow(ctx: Pick<QueryCtx, "db">, userId: Id<"users">) {
  return await ctx.db
    .query("profile_avatars")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .unique();
}

async function deleteStoredFile(ctx: MutationCtx, storageId: Id<"_storage">) {
  const stored = await ctx.db.system.get("_storage", storageId);
  if (stored !== null) await ctx.storage.delete(storageId);
}

/** Saves the caller's choice and deletes any earlier uploaded file. */
async function saveChoice(
  ctx: MutationCtx,
  userId: Id<"users">,
  source: AvatarSource,
  storageId?: Id<"_storage">,
) {
  const row = await avatarRow(ctx, userId);
  const next = {
    userId,
    source,
    ...(storageId !== undefined ? { storageId } : {}),
    updatedAt: Date.now(),
  };
  if (row === null) await ctx.db.insert("profile_avatars", next);
  else await ctx.db.replace("profile_avatars", row._id, next);

  const previous = row?.storageId;
  if (previous !== undefined && previous !== storageId) await deleteStoredFile(ctx, previous);
}

async function viewFor(ctx: QueryCtx, user: Doc<"users">) {
  const google = googleAvatarUrl(user.image);
  const row = await avatarRow(ctx, user._id);
  const source = row?.source ?? (google !== null ? "google" : "none");
  const googleAvailable = google !== null;

  if (source === "upload" && row?.storageId !== undefined) {
    const url = await ctx.storage.getUrl(row.storageId);
    if (url !== null) return { source: "upload" as const, url, googleAvailable };
  }
  if (source === "google" && google !== null) {
    return { source: "google" as const, url: google, googleAvailable };
  }
  return { source: "none" as const, url: null, googleAvailable };
}

/** The caller's avatar, for Settings and the workspace account controls. */
export const current = query({
  args: {},
  returns: avatarView,
  handler: async (ctx) => {
    const user = await requireCurrentPlatformUser(ctx);
    return await viewFor(ctx, user);
  },
});

/** Show the photo from the caller's last Google sign-in. */
export const chooseGoogle = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const user = await requireCurrentPlatformUserForMutation(ctx);
    if (googleAvatarUrl(user.image) === null) {
      throw new ConvexError({ code: AVATAR_ERROR.noGooglePhoto });
    }
    await saveChoice(ctx, user._id, "google");
    return null;
  },
});

/** Back to the blank placeholder. Deletes an uploaded photo. */
export const removePhoto = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const user = await requireCurrentPlatformUserForMutation(ctx);
    await saveChoice(ctx, user._id, "none");
    return null;
  },
});

/** Checks the session and spends one upload from the hourly allowance. */
export const startUpload = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const user = await requireCurrentPlatformUserForMutation(ctx);
    await limiter.limit(ctx, "avatarUpload", { key: user._id, throws: true });
    return null;
  },
});

/** Binds a file this action just stored to the caller, replacing any earlier one. */
export const commitUpload = internalMutation({
  args: { storageId: v.id("_storage") },
  returns: v.null(),
  handler: async (ctx, { storageId }) => {
    const user = await requireCurrentPlatformUserForMutation(ctx);
    const stored = await ctx.db.system.get("_storage", storageId);
    if (stored === null || stored.size > AVATAR_MAX_BYTES) {
      throw new ConvexError({ code: AVATAR_ERROR.tooLarge });
    }
    await saveChoice(ctx, user._id, "upload", storageId);
    return null;
  },
});

/**
 * Upload a new photo. The browser sends a cropped 512 px JPEG; the server
 * still checks the size and reads the type from the bytes. The file is stored
 * and bound to the caller here, so no client-chosen storage id is ever trusted.
 */
export const upload = action({
  args: { bytes: v.bytes() },
  returns: v.null(),
  handler: async (ctx, { bytes }) => {
    await ctx.runMutation(internal.account.avatar.startUpload, {});
    if (bytes.byteLength === 0) throw new ConvexError({ code: AVATAR_ERROR.empty });
    if (bytes.byteLength > AVATAR_MAX_BYTES) throw new ConvexError({ code: AVATAR_ERROR.tooLarge });
    const mime = sniffAvatarMime(new Uint8Array(bytes));
    if (mime === null) throw new ConvexError({ code: AVATAR_ERROR.unsupported });

    const storageId = await ctx.storage.store(new Blob([bytes], { type: mime }));
    try {
      await ctx.runMutation(internal.account.avatar.commitUpload, { storageId });
    } catch (error) {
      await ctx.storage.delete(storageId);
      throw error;
    }
    return null;
  },
});
