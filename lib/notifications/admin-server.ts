import "server-only";

import { convexAuthNextjsToken } from "@convex-dev/auth/nextjs/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { ConvexError } from "convex/values";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { isValidPlatformConvexUrl } from "@/lib/platform-convex-url";
import {
  DRAFT_PROBLEM_MESSAGES,
  normalizeInboxDraft,
  type BroadcastCategory,
  type InboxDraftProblem,
  type InboxStatus,
} from "./contracts";

/**
 * WP119-S2. The owner's broadcast console data layer, live or on local
 * fixtures. Every page and action resolves it, so the `/admin/*` middleware
 * gate is never the only check.
 *
 * - Development with `EDITORIAL_FIXTURE_MODE=local-demo` exactly: an
 *   in-memory store with the same rules. Compiled out of production builds,
 *   because `NODE_ENV` is inlined.
 * - Otherwise live Convex calls with the signed-in session's token. Convex
 *   re-checks the super admin and every rule; nothing here decides access.
 */

export type BroadcastRow = {
  id: string;
  category: BroadcastCategory;
  title: string;
  body: string;
  href: string | null;
  linkLabel: string | null;
  status: InboxStatus;
  publishedAt: number | null;
  createdAt: number;
  updatedAt: number;
};

export type BroadcastInput = {
  messageId: string | null;
  category: BroadcastCategory;
  title: string;
  body: string;
  href: string | null;
  linkLabel: string | null;
};

export type BroadcastErrorCode =
  | "FORBIDDEN"
  | "INVALID_DRAFT"
  | "NOT_FOUND"
  | "NOT_A_DRAFT"
  | "NOT_PUBLISHED"
  | "STALE"
  | "UNAVAILABLE";

export type BroadcastResult<T> = { ok: true; value: T } | { ok: false; code: BroadcastErrorCode; message: string };

export const BROADCAST_ERRORS: Record<Exclude<BroadcastErrorCode, "INVALID_DRAFT">, string> = {
  FORBIDDEN: "Your session cannot make this change. Sign in again as the owner.",
  NOT_FOUND: "That message no longer exists. Reload the page.",
  NOT_A_DRAFT: "That message was already sent. Reload the page to see it.",
  NOT_PUBLISHED: "That message is not live, so there is nothing to withdraw.",
  STALE: "The draft changed in another tab. Reload the page and check it before publishing.",
  UNAVAILABLE: "The change did not go through. Nothing was sent. Try again.",
};

export function broadcastFailure(code: BroadcastErrorCode, problem?: InboxDraftProblem): BroadcastResult<never> {
  if (code === "INVALID_DRAFT") {
    return { ok: false, code, message: problem === undefined ? "Check the message and try again." : DRAFT_PROBLEM_MESSAGES[problem] };
  }
  return { ok: false, code, message: BROADCAST_ERRORS[code] };
}

export type BroadcastBackend = {
  readonly mode: "fixture" | "live";
  list(): Promise<BroadcastRow[]>;
  saveDraft(input: BroadcastInput): Promise<BroadcastResult<{ messageId: string; updatedAt: number }>>;
  publish(messageId: string, expectedUpdatedAt: number): Promise<BroadcastResult<{ publishedAt: number }>>;
  withdraw(messageId: string): Promise<BroadcastResult<null>>;
  deleteDraft(messageId: string): Promise<BroadcastResult<null>>;
};

const KNOWN_CODES = new Set<BroadcastErrorCode>(["FORBIDDEN", "INVALID_DRAFT", "NOT_FOUND", "NOT_A_DRAFT", "NOT_PUBLISHED", "STALE"]);

function isProblem(value: unknown): value is InboxDraftProblem {
  return typeof value === "string" && value in DRAFT_PROBLEM_MESSAGES;
}

/** Maps a Convex refusal to one of ours. Argument validation (a malformed id) reads as "not found". */
function fromError(error: unknown): BroadcastResult<never> {
  if (error instanceof ConvexError && error.data !== null && typeof error.data === "object") {
    const data = error.data as { code?: unknown; problem?: unknown };
    if (typeof data.code === "string" && KNOWN_CODES.has(data.code as BroadcastErrorCode)) {
      return broadcastFailure(data.code as BroadcastErrorCode, isProblem(data.problem) ? data.problem : undefined);
    }
  }
  if (error instanceof Error && /ArgumentValidationError|does not match validator/i.test(error.message)) {
    return broadcastFailure("NOT_FOUND");
  }
  return broadcastFailure("UNAVAILABLE");
}

async function attempt<T>(run: () => Promise<T>): Promise<BroadcastResult<T>> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    return fromError(error);
  }
}

function liveBackend(token: string): BroadcastBackend {
  const id = (value: string) => value as Id<"inbox_messages">;
  return {
    mode: "live",
    list: () => fetchQuery(api.notifications.admin.list, {}, { token }),
    saveDraft: (input) =>
      attempt(() =>
        fetchMutation(
          api.notifications.admin.saveDraft,
          { ...input, messageId: input.messageId === null ? null : id(input.messageId) },
          { token },
        ),
      ),
    publish: (messageId, expectedUpdatedAt) =>
      attempt(() => fetchMutation(api.notifications.admin.publish, { messageId: id(messageId), expectedUpdatedAt }, { token })),
    withdraw: (messageId) => attempt(() => fetchMutation(api.notifications.admin.withdraw, { messageId: id(messageId) }, { token })),
    deleteDraft: (messageId) => attempt(() => fetchMutation(api.notifications.admin.deleteDraft, { messageId: id(messageId) }, { token })),
  };
}

/* Local fixtures ---------------------------------------------------------------- */

const fixtureStore: { rows: BroadcastRow[]; seeded: boolean } = { rows: [], seeded: false };

function fixtureId(): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  let value = "";
  for (let index = 0; index < 32; index += 1) value += alphabet[Math.floor(Math.random() * alphabet.length)];
  return value;
}

function seedFixtures(nowMs: number): void {
  if (fixtureStore.seeded) return;
  fixtureStore.seeded = true;
  const day = 24 * 60 * 60 * 1000;
  fixtureStore.rows = [
    {
      id: fixtureId(), category: "whats_new", title: "Collections are here",
      body: "Group your saved ideas into collections and find them under Saved.",
      href: "/dashboard/saved", linkLabel: "Open Saved", status: "published",
      publishedAt: nowMs - 2 * day, createdAt: nowMs - 3 * day, updatedAt: nowMs - 2 * day,
    },
    {
      id: fixtureId(), category: "announcement", title: "Live build this Saturday",
      body: "Join the Saturday build-along and ship a landing page with us.",
      href: null, linkLabel: null, status: "draft", publishedAt: null, createdAt: nowMs - day, updatedAt: nowMs - day,
    },
  ];
}

function fixtureBackend(): BroadcastBackend {
  seedFixtures(Date.now());
  const find = (messageId: string) => fixtureStore.rows.find((row) => row.id === messageId);
  return {
    mode: "fixture",
    list: async () => [...fixtureStore.rows].sort((a, b) => b.createdAt - a.createdAt),
    async saveDraft(input) {
      const checked = normalizeInboxDraft(input);
      if (!checked.ok) return broadcastFailure("INVALID_DRAFT", checked.problem);
      const now = Date.now();
      const draft = { ...checked.draft, category: input.category };
      if (input.messageId !== null) {
        const row = find(input.messageId);
        if (row === undefined) return broadcastFailure("NOT_FOUND");
        if (row.status !== "draft") return broadcastFailure("NOT_A_DRAFT");
        Object.assign(row, draft, { updatedAt: now });
        return { ok: true, value: { messageId: row.id, updatedAt: now } };
      }
      const row: BroadcastRow = { id: fixtureId(), ...draft, status: "draft", publishedAt: null, createdAt: now, updatedAt: now };
      fixtureStore.rows.push(row);
      return { ok: true, value: { messageId: row.id, updatedAt: now } };
    },
    async publish(messageId, expectedUpdatedAt) {
      const row = find(messageId);
      if (row === undefined) return broadcastFailure("NOT_FOUND");
      if (row.status !== "draft") return broadcastFailure("NOT_A_DRAFT");
      if (row.updatedAt !== expectedUpdatedAt) return broadcastFailure("STALE");
      const now = Date.now();
      Object.assign(row, { status: "published", publishedAt: now, updatedAt: now });
      return { ok: true, value: { publishedAt: now } };
    },
    async withdraw(messageId) {
      const row = find(messageId);
      if (row === undefined) return broadcastFailure("NOT_FOUND");
      if (row.status !== "published") return broadcastFailure("NOT_PUBLISHED");
      Object.assign(row, { status: "withdrawn", updatedAt: Date.now() });
      return { ok: true, value: null };
    },
    async deleteDraft(messageId) {
      const row = find(messageId);
      if (row === undefined) return broadcastFailure("NOT_FOUND");
      if (row.status !== "draft") return broadcastFailure("NOT_A_DRAFT");
      fixtureStore.rows = fixtureStore.rows.filter((entry) => entry.id !== messageId);
      return { ok: true, value: null };
    },
  };
}

/** The backend for this request, or null for anyone the server cannot vouch for. */
export async function resolveBroadcastBackend(): Promise<BroadcastBackend | null> {
  if (process.env.NODE_ENV !== "production" && process.env.EDITORIAL_FIXTURE_MODE === "local-demo") {
    return fixtureBackend();
  }
  if (!isValidPlatformConvexUrl(process.env.NEXT_PUBLIC_CONVEX_URL)) return null;
  const token = await convexAuthNextjsToken();
  if (!token) return null;
  const backend = liveBackend(token);
  try {
    // A cheap super-admin read: anyone the backend cannot vouch for stops here.
    await backend.list();
  } catch {
    return null;
  }
  return backend;
}

/** Request-time only, deduplicated per request. A refusal is indistinguishable from a missing page. */
export const requireBroadcastBackend = cache(async (): Promise<BroadcastBackend> => {
  await connection();
  const backend = await resolveBroadcastBackend();
  if (backend === null) notFound();
  return backend;
});
