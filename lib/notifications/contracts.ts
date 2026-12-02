/**
 * WP119. The member inbox contract, shared by Convex, the owner console and
 * the workspace UI. Pure values and checks only: no React, no Convex imports.
 */

/** Who a message is for. Broadcasts go to every member; personal ones to one. */
export const INBOX_AUDIENCES = ["everyone", "member"] as const;
export type InboxAudience = (typeof INBOX_AUDIENCES)[number];

/** `account` is for personal, system-sent messages; the owner picks from the other three. */
export const INBOX_CATEGORIES = ["announcement", "update", "whats_new", "account"] as const;
export type InboxCategory = (typeof INBOX_CATEGORIES)[number];

export const BROADCAST_CATEGORIES = ["announcement", "update", "whats_new"] as const satisfies readonly InboxCategory[];
export type BroadcastCategory = (typeof BROADCAST_CATEGORIES)[number];

export const INBOX_CATEGORY_LABELS: Record<InboxCategory, string> = {
  announcement: "Announcement",
  update: "Update",
  whats_new: "What's new",
  account: "Your account",
};

export const INBOX_STATUSES = ["draft", "published", "withdrawn"] as const;
export type InboxStatus = (typeof INBOX_STATUSES)[number];

export const TITLE_MAX = 120;
export const BODY_MAX = 2_000;
export const LINK_LABEL_MAX = 40;
export const HREF_MAX = 500;

/** Badges read "99+" past this; the summary never reads further. */
export const UNREAD_CAP = 99;
/** Newest unread items shown in the header panel. */
export const PANEL_ITEMS = 5;
/** The inbox page grows by this many items per "Show more". */
export const LIST_PAGE = 20;
/** The inbox page never reads more than this many items per view. */
export const LIST_MAX = 200;

export type InboxDraft = {
  category: InboxCategory;
  title: string;
  body: string;
  href: string | null;
  linkLabel: string | null;
};

export type InboxDraftProblem =
  | "TITLE_REQUIRED"
  | "TITLE_TOO_LONG"
  | "BODY_REQUIRED"
  | "BODY_TOO_LONG"
  | "LINK_INVALID"
  | "LINK_LABEL_TOO_LONG"
  | "LINK_LABEL_WITHOUT_LINK";

export const DRAFT_PROBLEM_MESSAGES: Record<InboxDraftProblem, string> = {
  TITLE_REQUIRED: "Add a title.",
  TITLE_TOO_LONG: `Keep the title to ${TITLE_MAX} characters.`,
  BODY_REQUIRED: "Add a message.",
  BODY_TOO_LONG: `Keep the message to ${BODY_MAX.toLocaleString("en-US")} characters.`,
  LINK_INVALID: "Use a path on this site, like /dashboard/explore, or a full https:// address.",
  LINK_LABEL_TOO_LONG: `Keep the link text to ${LINK_LABEL_MAX} characters.`,
  LINK_LABEL_WITHOUT_LINK: "Add a link, or clear the link text.",
};

/** Control characters other than tab and newline never belong in a message. */
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

function clean(value: string): string {
  return value.replace(/\r\n?/g, "\n").replace(CONTROL_CHARS, "").trim();
}

/**
 * A link is either a path on this site ("/dashboard", never "//host") or a
 * full `https:` address. Anything else (javascript:, data:, http:) is refused.
 */
export function isAllowedInboxHref(href: string): boolean {
  if (href.length === 0 || href.length > HREF_MAX) return false;
  if (/\s/.test(href)) return false;
  if (href.startsWith("/")) return !href.startsWith("//") && !href.startsWith("/\\");
  try {
    const url = new URL(href);
    return url.protocol === "https:" && url.hostname.length > 0 && url.username === "" && url.password === "";
  } catch {
    return false;
  }
}

export function isExternalInboxHref(href: string): boolean {
  return !href.startsWith("/");
}

/** Trims and checks one draft. Returns the cleaned draft, or the first problem. */
export function normalizeInboxDraft(input: InboxDraft):
  | { ok: true; draft: InboxDraft }
  | { ok: false; problem: InboxDraftProblem } {
  const title = clean(input.title).replace(/\s+/g, " ");
  const body = clean(input.body).replace(/\n{3,}/g, "\n\n");
  const href = input.href === null ? "" : clean(input.href);
  const linkLabel = input.linkLabel === null ? "" : clean(input.linkLabel).replace(/\s+/g, " ");

  if (title.length === 0) return { ok: false, problem: "TITLE_REQUIRED" };
  if (title.length > TITLE_MAX) return { ok: false, problem: "TITLE_TOO_LONG" };
  if (body.length === 0) return { ok: false, problem: "BODY_REQUIRED" };
  if (body.length > BODY_MAX) return { ok: false, problem: "BODY_TOO_LONG" };
  if (href.length > 0 && !isAllowedInboxHref(href)) return { ok: false, problem: "LINK_INVALID" };
  if (linkLabel.length > LINK_LABEL_MAX) return { ok: false, problem: "LINK_LABEL_TOO_LONG" };
  if (linkLabel.length > 0 && href.length === 0) return { ok: false, problem: "LINK_LABEL_WITHOUT_LINK" };

  return {
    ok: true,
    draft: {
      category: input.category,
      title,
      body,
      href: href.length > 0 ? href : null,
      linkLabel: linkLabel.length > 0 ? linkLabel : null,
    },
  };
}

/** One inbox item as the member's UI receives it. */
export type InboxItem = {
  id: string;
  category: InboxCategory;
  title: string;
  body: string;
  href: string | null;
  linkLabel: string | null;
  publishedAt: number;
  unread: boolean;
};
