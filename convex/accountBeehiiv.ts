import { getAuthUserId } from "@convex-dev/auth/server";
import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalAction, internalMutation, internalQuery, mutation } from "./_generated/server";

const MAX_ATTEMPTS = 5;
const BASE_RETRY_MS = 60_000;
const LEASE_MS = 10 * 60_000;

type Env = Record<string, string | undefined>;
type Outcome = { state: "synced" | "skipped"; result: string };

class SyncFailure extends Error {
  constructor(readonly retryable: boolean, readonly reason: string) {
    super(reason);
  }
}

function requireConfig(env: Env) {
  const key = env.BEEHIIV_API_KEY?.trim();
  const publicationId = env.BEEHIIV_PUBLICATION_ID?.trim();
  const automationId = env.BEEHIIV_ACCOUNT_AUTOMATION_ID?.trim();
  const field = env.BEEHIIV_ACCOUNT_FIELD?.trim();
  const silent = env.BEEHIIV_ACCOUNT_MODE === "existing_only";
  if (env.BEEHIIV_ACCOUNT_MODE && !silent) throw new SyncFailure(false, "configuration_required");
  if (silent && !field) throw new SyncFailure(false, "configuration_required");
  if (!key || !publicationId || (!automationId && !field)) throw new SyncFailure(false, "configuration_required");
  return { key, publicationId, automationId: silent ? undefined : automationId, field, silent };
}

// Beehiiv can accept a subscription while dropping an unknown custom field.
async function checkFieldResponse(response: Response) {
  const body = await response.json().catch(() => null);
  if (!body?.data?.id || body.warnings?.length) throw new SyncFailure(false, "field_confirmation_required");
}

/** Pure HTTP seam; no provider body, email or key is put into errors/logs. */
export async function syncBeehiivAccount(email: string, env: Env, transport: typeof fetch = fetch, optIn?: { importSubmitted: boolean }): Promise<Outcome> {
  const { key, publicationId, automationId, field, silent } = requireConfig(env);
  const base = `https://api.beehiiv.com/v2/publications/${encodeURIComponent(publicationId)}`;
  const customFields = field ? [{ name: field, value: "true" }] : undefined;
  const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  let lookup: Response;
  try {
    lookup = await transport(`${base}/subscriptions/by_email/${encodeURIComponent(email)}`, { headers, signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new SyncFailure(true, "lookup_unavailable");
  }
  if (lookup.status !== 404 && !lookup.ok) {
    throw new SyncFailure(lookup.status === 429 || lookup.status >= 500, "lookup_failed");
  }

  if (lookup.status === 404) {
    if (optIn) {
      if (!silent || !field) throw new SyncFailure(false, "configuration_required");
      if (optIn.importSubmitted) throw new SyncFailure(true, "awaiting_import");
      // A single-contact import bypasses ordinary Signed up triggers. Never enroll
      // the import into an automation, subscribe it to lists, or revive an opt-out.
      const response = await transport(base + "/bulk_subscriptions", {
        method: "POST", headers, signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({ subscriptions: [{
          email, reactivate_existing: false, send_welcome_email: false,
          double_opt_override: "off", skip_newsletter_list_auto_subscribe: true,
          custom_fields: customFields, utm_source: "platform_account", utm_medium: "account_creation",
        }] }),
      }).catch(() => { throw new SyncFailure(true, "import_unavailable"); });
      if (!response.ok) throw new SyncFailure(response.status === 429 || response.status >= 500,
        "import_failed");
      throw new SyncFailure(true, "awaiting_import");
    }
    if (silent) return { state: "skipped", result: "held_no_email" };
    let created: Response;
    try {
      created = await transport(`${base}/subscriptions`, {
        method: "POST", headers, signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({
          email, reactivate_existing: false, send_welcome_email: false,
          double_opt_override: "on", automation_ids: automationId ? [automationId] : undefined, custom_fields: customFields,
          utm_source: "platform_account", utm_medium: "account_creation",
        }),
      });
    } catch {
      // A timed-out write may have succeeded. A retry could enroll twice.
      throw new SyncFailure(false, "create_outcome_unknown");
    }
    if (!created.ok) throw new SyncFailure(created.status === 429, "create_failed");
    if (field) await checkFieldResponse(created);
    return { state: "synced", result: "new_double_opt_in" };
  }

  let payload: unknown;
  try { payload = await lookup.json(); } catch { throw new SyncFailure(true, "lookup_invalid"); }
  const data = typeof payload === "object" && payload !== null && "data" in payload
    ? (payload as { data: unknown }).data : null;
  const status = typeof data === "object" && data !== null && "status" in data
    ? (data as { status: unknown }).status : null;
  if (typeof status !== "string") throw new SyncFailure(true, "lookup_invalid");
  if (optIn?.importSubmitted && status === "validating") throw new SyncFailure(true, "awaiting_import");
  if (optIn?.importSubmitted && status === "pending") throw new SyncFailure(false, "unexpected_pending");
  const pendingConfirmation = status === "validating" || status === "pending";
  if (status !== "active" && !(field && pendingConfirmation)) return { state: "skipped", result: "existing_not_active" };

  if (field) {
    const id = data && typeof data === "object" && "id" in data ? data.id : null;
    if (typeof id !== "string" || !id.startsWith("sub_")) throw new SyncFailure(true, "lookup_invalid");
    let update: Response;
    try {
      update = await transport(`${base}/subscriptions/${encodeURIComponent(id)}`, {
        method: "PATCH", headers, signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({ custom_fields: customFields }),
      });
    } catch {
      throw new SyncFailure(true, "field_update_unavailable");
    }
    if (!update.ok) throw new SyncFailure(update.status === 429 || update.status >= 500, "field_update_failed");
    await checkFieldResponse(update);
    if (silent) {
      // Adding a tag to a known subscription preserves its existing status.
      const response = await transport(`${base}/subscriptions/${encodeURIComponent(id)}/tags`, {
        method: "POST", headers, signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({ tags: [field] }),
      });
      if (!response.ok) throw new SyncFailure(response.status === 429 || response.status >= 500, "tag_update_failed");
      if (optIn && env.BEEHIIV_ACCOUNT_SEGMENT_ID) {
        const segment = encodeURIComponent(env.BEEHIIV_ACCOUNT_SEGMENT_ID);
        const refreshed = await transport(base + "/segments/" + segment + "/recalculate", {
          method: "PUT", headers, signal: AbortSignal.timeout(15_000),
        });
        if (!refreshed.ok) throw new SyncFailure(refreshed.status === 429 || refreshed.status >= 500, "segment_refresh_failed");
      }
      return { state: "synced", result: optIn && status === "active" ? "opted_in_active" : "existing_tagged" };
    }
    if (pendingConfirmation) return { state: "synced", result: "existing_pending_marked" };
  }

  if (!automationId) return { state: "synced", result: "existing_active_marked" };
  let journey: Response;
  try {
    journey = await transport(`${base}/automations/${encodeURIComponent(automationId)}/journeys`, {
      method: "POST", headers, signal: AbortSignal.timeout(15_000), body: JSON.stringify({ email }),
    });
  } catch {
    throw new SyncFailure(false, "journey_outcome_unknown");
  }
  if (!journey.ok) throw new SyncFailure(journey.status === 429, "journey_failed");
  return { state: "synced", result: "existing_active_enrolled" };
}

/** Record the checkbox choice only for the authenticated, verified address. */
export const optInAtSignup = mutation({
  args: { source: v.optional(v.literal("settings")) },
  returns: v.null(),
  handler: async (ctx, { source }) => {
    const userId = await getAuthUserId(ctx);
    const user = userId && await ctx.db.get("users", userId);
    if (!userId || !user?.email || !user.emailVerificationTime || user.isAnonymous ||
        user.accountClosureRequestedAt !== undefined) throw new Error("Verified account required");
    const row = await ctx.db.query("account_beehiiv_sync").withIndex("by_user", q => q.eq("userId", userId)).unique();
    if (row && row.email !== user.email) throw new Error("Account address changed");
    if (row?.settingsDeclinedAt && (row.state === "processing" || row.state === "pending")) throw new Error("Preference update in progress");
    if (row?.signupOptInAt && !row.settingsDeclinedAt && row.state !== "failed" && (source !== "settings" || row.state === "pending" || row.state === "processing")) return null;
    const consent = { signupOptInAt: Date.now(), settingsDeclinedAt: undefined, consentVersion: source === "settings" ? "settings-newsletter-v1" as const : "signup-newsletter-v1" as const };
    if (row?.state === "processing") {
      // The existing worker will schedule the consented job when its lookup finishes.
      await ctx.db.patch("account_beehiiv_sync", row._id, consent);
      return null;
    }
    const pending = { ...consent, state: "pending" as const, updatedAt: Date.now(), attempts: 0 };
    if (row) await ctx.db.patch("account_beehiiv_sync", row._id, { ...pending, result: undefined });
    else await ctx.db.insert("account_beehiiv_sync", { ...pending, userId, email: user.email });
    await ctx.scheduler.runAfter(0, internal.accountBeehiiv.sync, { userId });
    return null;
  },
});

export const claim = internalMutation({
  args: { userId: v.id("users") },
  returns: v.union(v.object({ email: v.string(), declined: v.optional(v.boolean()), optedIn: v.optional(v.boolean()), importSubmitted: v.optional(v.boolean()) }), v.null()),
  handler: async (ctx, { userId }) => {
    const row = await ctx.db.query("account_beehiiv_sync").withIndex("by_user", (q) => q.eq("userId", userId)).unique();
    if (!row || row.state === "synced" || row.state === "skipped" || row.state === "failed") return null;
    if (row.state === "processing") {
      if (Date.now() - row.updatedAt >= LEASE_MS - 30_000) {
        await ctx.db.patch("account_beehiiv_sync", row._id, { state: "failed", result: "worker_outcome_unknown", updatedAt: Date.now() });
      }
      return null;
    }
    const user = await ctx.db.get(userId);
    if (!user?.emailVerificationTime || user.accountClosureRequestedAt !== undefined || user.isAnonymous || user.email !== row.email) {
      await ctx.db.patch("account_beehiiv_sync", row._id, { state: "skipped", result: "account_ineligible", updatedAt: Date.now() });
      return null;
    }
    if (row.attempts >= MAX_ATTEMPTS) {
      await ctx.db.patch("account_beehiiv_sync", row._id, { state: "failed", result: "retry_limit", updatedAt: Date.now() });
      return null;
    }
    await ctx.db.patch("account_beehiiv_sync", row._id, { state: "processing", attempts: row.attempts + 1, updatedAt: Date.now() });
    await ctx.scheduler.runAfter(LEASE_MS, internal.accountBeehiiv.sync, { userId });
    if (row.settingsDeclinedAt) return { email: row.email, declined: true };
    return { email: row.email, ...(row.signupOptInAt ? { optedIn: true, importSubmitted: !!row.importSubmitted } : {}) };
  },
});

export const finish = internalMutation({
  args: {
    userId: v.id("users"),
    outcome: v.union(v.literal("synced"), v.literal("skipped"), v.literal("retry"), v.literal("failed")),
    result: v.string(),
    processedOptIn: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (ctx, { userId, outcome, result, processedOptIn }) => {
    const row = await ctx.db.query("account_beehiiv_sync").withIndex("by_user", (q) => q.eq("userId", userId)).unique();
    if (!row || row.state !== "processing") return null;
    if (!row.settingsDeclinedAt && row.signupOptInAt && !processedOptIn) {
      await ctx.db.patch("account_beehiiv_sync", row._id, { state: "pending", attempts: 0, updatedAt: Date.now(), result: undefined });
      await ctx.scheduler.runAfter(0, internal.accountBeehiiv.sync, { userId });
      return null;
    }
    const retry = outcome === "retry" && row.attempts < MAX_ATTEMPTS;
    await ctx.db.patch("account_beehiiv_sync", row._id, {
      ...(result === "awaiting_import" ? { importSubmitted: true } : {}),
      state: retry ? "pending" : outcome === "retry" ? "failed" : outcome,
      result: retry ? result : outcome === "retry" ? `${result}:retry_limit` : result,
      updatedAt: Date.now(),
    });
    if (retry) await ctx.scheduler.runAfter((result === "awaiting_import" && !row.importSubmitted ? 1500 : BASE_RETRY_MS) * 2 ** (row.attempts - 1), internal.accountBeehiiv.sync, { userId });
    return null;
  },
});

/** Operator recovery after fixing configuration, a read-only lookup outage,
 * or a stuck opted-in import. */
export const retryFailed = internalMutation({
  args: { userId: v.id("users") },
  returns: v.boolean(),
  handler: async (ctx, { userId }) => {
    const row = await ctx.db.query("account_beehiiv_sync").withIndex("by_user", (q) => q.eq("userId", userId)).unique();
    if (!row || row.state !== "failed" || !(
      row.result === "configuration_required" || row.result?.startsWith("lookup_") ||
      (row.signupOptInAt && ["import_unavailable:retry_limit", "import_failed:retry_limit", "awaiting_import:retry_limit", "segment_refresh_failed:retry_limit", "unexpected_pending"].includes(row.result ?? ""))
    )) return false;
    await ctx.db.patch("account_beehiiv_sync", row._id, { state: "pending", attempts: 0, result: undefined, updatedAt: Date.now() });
    await ctx.scheduler.runAfter(0, internal.accountBeehiiv.sync, { userId });
    return true;
  },
});

export const sync = internalAction({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    const claimed: { email: string; declined?: boolean; optedIn?: boolean; importSubmitted?: boolean } | null = await ctx.runMutation(internal.accountBeehiiv.claim, { userId });
    if (!claimed) return null;
    try {
      // Convex exposes environment variables by name. They are not enumerable.
      const config = {
        BEEHIIV_API_KEY: process.env.BEEHIIV_API_KEY,
        BEEHIIV_PUBLICATION_ID: process.env.BEEHIIV_PUBLICATION_ID,
        BEEHIIV_ACCOUNT_FIELD: process.env.BEEHIIV_ACCOUNT_FIELD,
        BEEHIIV_ACCOUNT_SEGMENT_ID: process.env.BEEHIIV_ACCOUNT_SEGMENT_ID,
        BEEHIIV_ACCOUNT_MODE: "existing_only",
      };
      const outcome = claimed.declined ? await unsubscribeAccount(claimed.email) : await syncBeehiivAccount(claimed.email, config, fetch,
        claimed.optedIn ? { importSubmitted: !!claimed.importSubmitted } : undefined);
      await ctx.runMutation(internal.accountBeehiiv.finish, { userId, processedOptIn: claimed.optedIn, outcome: outcome.state, result: outcome.result });
    } catch (error) {
      const failure = error instanceof SyncFailure ? error : new SyncFailure(true, "unexpected_failure");
      await ctx.runMutation(internal.accountBeehiiv.finish, {
        userId, processedOptIn: claimed.optedIn, outcome: failure.retryable ? "retry" : "failed", result: failure.reason,
      });
    }
    return null;
  },
});

/** Inspect one page before opting into writes. Never replay a possibly successful provider write. */
export const reconcileAccounts = internalMutation({
  args: { paginationOpts: paginationOptsValidator, apply: v.optional(v.boolean()) },
  handler: async (ctx, { paginationOpts, apply }) => {
    const { page, isDone, continueCursor } = await ctx.db.query("users").paginate({
      ...paginationOpts, numItems: Math.min(50, paginationOpts.numItems),
    });
    const counts = { missing: 0, configurationFailed: 0, ineligible: 0, unchanged: 0 };
    for (const user of page) {
      if (!user.email || !user.emailVerificationTime || user.isAnonymous || user.accountClosureRequestedAt !== undefined) {
        counts.ineligible++;
        continue;
      }
      const row = await ctx.db.query("account_beehiiv_sync").withIndex("by_user", q => q.eq("userId", user._id)).unique();
      if (row && (row.state !== "failed" || row.result !== "configuration_required" || row.email !== user.email)) {
        counts.unchanged++;
        continue;
      }
      if (row) counts.configurationFailed++;
      else counts.missing++;
      if (!apply) continue;
      const pending = { state: "pending" as const, attempts: 0, updatedAt: Date.now() };
      if (row) await ctx.db.patch("account_beehiiv_sync", row._id, { ...pending, result: undefined });
      else await ctx.db.insert("account_beehiiv_sync", { ...pending, userId: user._id, email: user.email });
      await ctx.scheduler.runAfter((counts.missing + counts.configurationFailed) * 1500, internal.accountBeehiiv.sync, { userId: user._id });
    }
    return { counts, isDone, continueCursor };
  },
});

export const preferenceAccount = internalQuery({
  args: {},
  handler: async (ctx) => {
    const id = await getAuthUserId(ctx);
    const user = id && await ctx.db.get("users", id);
    if (!user?.email || !user.emailVerificationTime || user.isAnonymous || user.accountClosureRequestedAt !== undefined) {
      throw new Error("Verified account required");
    }
    const row = await ctx.db.query("account_beehiiv_sync").withIndex("by_user", q => q.eq("userId", user._id)).unique();
    return { email: user.email, declined: !!row?.settingsDeclinedAt,
      pending: !!(row?.signupOptInAt || row?.settingsDeclinedAt) && (row.state === "pending" || row.state === "processing"),
      failed: !!(row?.signupOptInAt || row?.settingsDeclinedAt) && row.state === "failed" };
  },
});

async function preferenceLookup(email: string) {
  const { key, publicationId, field } = requireConfig({
    BEEHIIV_API_KEY: process.env.BEEHIIV_API_KEY, BEEHIIV_PUBLICATION_ID: process.env.BEEHIIV_PUBLICATION_ID,
    BEEHIIV_ACCOUNT_FIELD: process.env.BEEHIIV_ACCOUNT_FIELD, BEEHIIV_ACCOUNT_MODE: "existing_only",
  });
  const base = "https://api.beehiiv.com/v2/publications/" + encodeURIComponent(publicationId);
  const headers = { Authorization: "Bearer " + key, "Content-Type": "application/json" };
  const response = await fetch(base + "/subscriptions/by_email/" + encodeURIComponent(email) + "?expand%5B%5D=custom_fields&expand%5B%5D=tags", { headers, signal: AbortSignal.timeout(15000) });
  if (response.status === 404) return { base, headers, subscriber: null, marked: false };
  if (!response.ok) throw new Error("Could not read newsletter preference");
  const { data } = await response.json();
  if (typeof data?.id !== "string" || typeof data.status !== "string" || data.email?.toLowerCase() !== email.toLowerCase()) throw new Error("Invalid newsletter record");
  return { base, headers, subscriber: { id: data.id as string, status: data.status as string },
    marked: data.custom_fields?.some((f: { name: string; value: unknown }) => f.name === field && f.value === "true") === true && data.tags?.some((tag: string) => tag.toLowerCase() === field?.toLowerCase()) === true };
}

type Preference = "new" | "off" | "active" | "existing" | "suppressed" | "pending" | "processing" | "failed";
export const readPreference = action({
  args: {},
  handler: async (ctx): Promise<Preference> => {
    const account = await ctx.runQuery(internal.accountBeehiiv.preferenceAccount, {});
    if (account.pending) return "processing";
    if (account.failed) return "failed";
    const { subscriber, marked } = await preferenceLookup(account.email);
    if (!subscriber) return account.declined ? "off" : "new";
    if (subscriber.status === "active") return marked ? "active" : "existing";
    if (["pending", "validating"].includes(subscriber.status)) return "pending";
    return "suppressed";
  },
});

export const declinePreference = mutation({
  args: { unsubscribePublication: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { unsubscribePublication }) => {
    const id = await getAuthUserId(ctx);
    const user = id && await ctx.db.get("users", id);
    if (!user?.email || !user.emailVerificationTime || user.isAnonymous || user.accountClosureRequestedAt !== undefined) throw new Error("Verified account required");
    const row = await ctx.db.query("account_beehiiv_sync").withIndex("by_user", q => q.eq("userId", user._id)).unique();
    if (row && row.email !== user.email) throw new Error("Account address changed");
    if (row?.state === "processing" || (row?.state === "pending" && row.signupOptInAt)) throw new Error("Preference update in progress");
    const now = Date.now();
    const pending = { settingsDeclinedAt: now, state: unsubscribePublication ? "pending" as const : "synced" as const, result: unsubscribePublication ? undefined : "settings_off", attempts: 0, updatedAt: now };
    if (row) await ctx.db.patch("account_beehiiv_sync", row._id, { ...pending, importSubmitted: undefined });
    else await ctx.db.insert("account_beehiiv_sync", { ...pending, userId: user._id, email: user.email });
    if (unsubscribePublication) await ctx.scheduler.runAfter(0, internal.accountBeehiiv.sync, { userId: user._id });
    return null;
  },
});

async function unsubscribeAccount(email: string): Promise<Outcome> {
  const { base, headers, subscriber } = await preferenceLookup(email);
  if (subscriber && ["active", "pending", "validating"].includes(subscriber.status)) {
    const response = await fetch(base + "/subscriptions/" + encodeURIComponent(subscriber.id), {
      method: "PATCH", headers, body: JSON.stringify({ unsubscribe: true }), signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new SyncFailure(response.status === 429 || response.status >= 500, "unsubscribe_failed");
  }
  return { state: "synced", result: "settings_off" };
}
