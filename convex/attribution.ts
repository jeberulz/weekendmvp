import { v } from "convex/values";
import { sanitizeFirstTouch } from "../lib/signup-attribution";
import { mutation } from "./_generated/server";
import { requireCurrentPlatformUserForMutation } from "./platform/authz";
import { firstTouchValidator } from "./platform/validators";
import { EMAIL_MAGIC_LINK_MAX_AGE_SECONDS } from "./resendMagicLink";

export const SIGNUP_FRESH_WINDOW_MS = (EMAIL_MAGIC_LINK_MAX_AGE_SECONDS + 60 * 60) * 1000;

export const recordSignup = mutation({
  args: { attribution: v.optional(firstTouchValidator) },
  returns: v.object({ firstTime: v.boolean() }),
  handler: async (ctx, { attribution }) => {
    const user = await requireCurrentPlatformUserForMutation(ctx);
    const now = Date.now();
    if (
      user.firstTouchRecordedAt !== undefined ||
      now - user._creationTime > SIGNUP_FRESH_WINDOW_MS ||
      user.accountClosureRequestedAt !== undefined ||
      Object.keys(firstTouchValidator.fields).some(key => key in user)
    ) {
      return { firstTime: false };
    }
    await ctx.db.patch("users", user._id, {
      ...sanitizeFirstTouch(attribution, now),
      firstTouchRecordedAt: now,
    });
    return { firstTime: true };
  },
});
