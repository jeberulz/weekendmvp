"use client";

import { useId, useRef, useState, useTransition } from "react";

import {
  deleteBroadcastDraftAction,
  publishBroadcastAction,
  saveBroadcastDraftAction,
  withdrawBroadcastAction,
} from "@/app/admin/notifications/_actions";
import { CategoryMark } from "@/components/platform/notifications/parts";
import type { BroadcastRow } from "@/lib/notifications/admin-server";
import {
  BODY_MAX,
  BROADCAST_CATEGORIES,
  DRAFT_PROBLEM_MESSAGES,
  INBOX_CATEGORY_LABELS,
  LINK_LABEL_MAX,
  TITLE_MAX,
  normalizeInboxDraft,
  type BroadcastCategory,
  type InboxDraftProblem,
} from "@/lib/notifications/contracts";
import { cn } from "@/lib/utils";

/**
 * WP120-S2. Compose, preview, publish and withdraw broadcasts. Every write is
 * a server action that Convex re-checks; this component only shapes input
 * and reports what happened.
 */

const focusRing =
  "outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-(--ed-focus)";
const input = cn(
  "w-full rounded-md border border-(--ed-input) bg-(--ed-surface) px-3 py-2 text-sm text-(--ed-text) placeholder:text-(--ed-text-2) aria-[invalid=true]:border-(--ed-danger)",
  focusRing,
);
const primaryButton = cn(
  "inline-flex min-h-11 items-center justify-center rounded-md bg-(--ed-text) px-4 text-sm font-semibold text-(--ed-surface) disabled:cursor-wait disabled:opacity-60",
  focusRing,
);
const secondaryButton = cn(
  "inline-flex min-h-11 items-center justify-center rounded-md border border-(--ed-border-strong) bg-(--ed-surface) px-4 text-sm font-medium text-(--ed-text) hover:bg-(--ed-sunk) disabled:cursor-wait disabled:opacity-60",
  focusRing,
);
const linkButton = cn("min-h-11 rounded px-2 text-sm font-medium underline-offset-4 hover:underline disabled:opacity-60", focusRing);

type Fields = {
  category: BroadcastCategory;
  title: string;
  body: string;
  href: string;
  linkLabel: string;
};

const EMPTY: Fields = { category: "announcement", title: "", body: "", href: "", linkLabel: "" };

type Editing = { messageId: string | null; updatedAt: number | null; saved: Fields | null };

const PROBLEM_FIELD: Record<InboxDraftProblem, keyof Fields> = {
  TITLE_REQUIRED: "title",
  TITLE_TOO_LONG: "title",
  BODY_REQUIRED: "body",
  BODY_TOO_LONG: "body",
  LINK_INVALID: "href",
  LINK_LABEL_TOO_LONG: "linkLabel",
  LINK_LABEL_WITHOUT_LINK: "linkLabel",
};

function toDraft(fields: Fields) {
  return {
    category: fields.category,
    title: fields.title,
    body: fields.body,
    href: fields.href.trim() === "" ? null : fields.href,
    linkLabel: fields.linkLabel.trim() === "" ? null : fields.linkLabel,
  };
}

function sameFields(a: Fields | null, b: Fields): boolean {
  return a !== null && a.category === b.category && a.title === b.title && a.body === b.body && a.href === b.href && a.linkLabel === b.linkLabel;
}

/** "2026-11-20 14:03 UTC": the same on the server and in every browser. */
function formatWhen(ms: number): string {
  return `${new Date(ms).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

const STATUS_LABEL = { draft: "Draft", published: "Live", withdrawn: "Withdrawn" } as const;
const STATUS_STYLE = {
  draft: "border-(--ed-border-strong) text-(--ed-text-2)",
  published: "border-(--ed-success) bg-(--ed-success-bg) text-(--ed-success)",
  withdrawn: "border-(--ed-border) bg-(--ed-sunk) text-(--ed-text-2)",
} as const;

function Preview({ fields }: { fields: Fields }) {
  const title = fields.title.trim() || "Your title";
  const body = fields.body.trim() || "Your message shows here, as members will read it.";
  const hasLink = fields.href.trim() !== "";
  return (
    <div className="theme-desk rounded-xl border border-home-rule bg-home-paper p-3 font-sans text-home-ink">
      <div className="flex gap-3 rounded-xl bg-home-card px-3 py-4 shadow-[inset_0_0_0_1px_var(--color-home-rule)]">
        <CategoryMark category={fields.category} className="mt-0.5" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-start justify-between gap-3">
            <p className="text-[15px] font-semibold leading-6 text-home-ink">{title}</p>
            <span className="flex shrink-0 items-center gap-2 pt-0.5">
              <span className="text-[13px] text-home-ink-3">Today</span>
              <span aria-hidden className="size-2 rounded-full bg-home-orange" />
            </span>
          </div>
          <p className="text-xs uppercase tracking-[0.06em] text-home-ink-3">{INBOX_CATEGORY_LABELS[fields.category]}</p>
          <p className="whitespace-pre-line break-words text-[14px] leading-6 text-home-ink-2">{body}</p>
          {hasLink ? (
            <p className="mt-1 text-sm font-medium text-home-orange-ink">{fields.linkLabel.trim() || "Open"}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function BroadcastConsole({ rows }: { rows: BroadcastRow[] }) {
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [editing, setEditing] = useState<Editing>({ messageId: null, updatedAt: null, saved: null });
  const [problem, setProblem] = useState<InboxDraftProblem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const titleRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const ids = { title: useId(), body: useId(), href: useId(), linkLabel: useId(), titleCount: useId(), bodyCount: useId(), hrefHint: useId(), labelHint: useId(), err: useId() };

  const dirty = !sameFields(editing.saved, fields);
  const invalid = (field: keyof Fields) => problem !== null && PROBLEM_FIELD[problem] === field;

  function update<K extends keyof Fields>(key: K, value: Fields[K]) {
    setFields((current) => ({ ...current, [key]: value }));
    setProblem(null);
    setError(null);
    setConfirming(false);
  }

  function reset() {
    setFields(EMPTY);
    setEditing({ messageId: null, updatedAt: null, saved: null });
    setProblem(null);
    setError(null);
    setConfirming(false);
  }

  /** Checks locally first, so the owner sees the field at fault before any round trip. */
  function check(): boolean {
    const checked = normalizeInboxDraft(toDraft(fields));
    if (checked.ok) return true;
    setProblem(checked.problem);
    setError(DRAFT_PROBLEM_MESSAGES[checked.problem]);
    return false;
  }

  /** Saves when there is anything unsaved; returns the version to publish. */
  async function save(): Promise<{ messageId: string; updatedAt: number } | null> {
    if (!dirty && editing.messageId !== null && editing.updatedAt !== null) {
      return { messageId: editing.messageId, updatedAt: editing.updatedAt };
    }
    const result = await saveBroadcastDraftAction({ messageId: editing.messageId, ...toDraft(fields) });
    if (!result.ok) {
      setError(result.message);
      return null;
    }
    setEditing({ messageId: result.value.messageId, updatedAt: result.value.updatedAt, saved: fields });
    return result.value;
  }

  function onSave() {
    if (!check()) return;
    startTransition(async () => {
      const saved = await save();
      if (saved) setStatus("Draft saved. Members cannot see it until you publish.");
    });
  }

  function onAskPublish() {
    if (!check()) return;
    setConfirming(true);
    // The confirm button renders on the next paint.
    requestAnimationFrame(() => confirmRef.current?.focus());
  }

  function onPublish() {
    startTransition(async () => {
      const saved = await save();
      if (!saved) return;
      const result = await publishBroadcastAction({ messageId: saved.messageId, expectedUpdatedAt: saved.updatedAt });
      if (!result.ok) {
        setError(result.message);
        setConfirming(false);
        return;
      }
      reset();
      setStatus("Published. Every member sees it in their inbox now.");
      titleRef.current?.focus();
    });
  }

  function onEdit(row: BroadcastRow) {
    const loaded: Fields = {
      category: row.category,
      title: row.title,
      body: row.body,
      href: row.href ?? "",
      linkLabel: row.linkLabel ?? "",
    };
    setFields(loaded);
    setEditing({ messageId: row.id, updatedAt: row.updatedAt, saved: loaded });
    setProblem(null);
    setError(null);
    setConfirming(false);
    setStatus(`Editing the draft “${row.title}”.`);
    titleRef.current?.focus();
  }

  function onWithdraw(row: BroadcastRow) {
    if (!window.confirm(`Withdraw “${row.title}”? It disappears from every member's inbox.`)) return;
    startTransition(async () => {
      const result = await withdrawBroadcastAction({ messageId: row.id });
      setStatus(result.ok ? `Withdrew “${row.title}”.` : result.message);
    });
  }

  function onDelete(row: BroadcastRow) {
    if (!window.confirm(`Delete the draft “${row.title}”? This cannot be undone.`)) return;
    startTransition(async () => {
      const result = await deleteBroadcastDraftAction({ messageId: row.id });
      if (result.ok && editing.messageId === row.id) reset();
      setStatus(result.ok ? `Deleted the draft “${row.title}”.` : result.message);
    });
  }

  const titleLength = fields.title.trim().length;
  const bodyLength = fields.body.trim().length;

  return (
    <>
      <p role="status" className="sr-only">
        {status}
      </p>

      <div className="mb-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-labelledby="compose-heading" className="rounded-lg border border-(--ed-border) bg-(--ed-surface) p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 id="compose-heading" className="text-lg font-semibold">
              {editing.messageId === null ? "New message" : "Edit draft"}
            </h2>
            {editing.messageId !== null ? (
              <button type="button" onClick={reset} className={linkButton} disabled={pending}>
                Start a new message
              </button>
            ) : null}
          </div>

          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              onAskPublish();
            }}
            className="flex flex-col gap-5"
            aria-describedby={error ? ids.err : undefined}
          >
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Type</legend>
              <div className="flex flex-wrap gap-2">
                {BROADCAST_CATEGORIES.map((category) => (
                  <label
                    key={category}
                    className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-(--ed-border-strong) px-3 text-sm has-checked:border-(--ed-text) has-checked:bg-(--ed-selected) has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--ed-focus)"
                  >
                    <input
                      type="radio"
                      name="category"
                      value={category}
                      checked={fields.category === category}
                      onChange={() => update("category", category)}
                      className="size-4 accent-(--ed-text)"
                    />
                    {INBOX_CATEGORY_LABELS[category]}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="flex flex-col gap-1.5">
              <label htmlFor={ids.title} className="text-sm font-semibold">
                Title
              </label>
              <input
                ref={titleRef}
                id={ids.title}
                value={fields.title}
                onChange={(event) => update("title", event.target.value)}
                maxLength={TITLE_MAX * 2}
                aria-invalid={invalid("title")}
                aria-describedby={ids.titleCount}
                className={input}
              />
              <p id={ids.titleCount} className={cn("text-xs", titleLength > TITLE_MAX ? "text-(--ed-danger)" : "text-(--ed-text-2)")}>
                {titleLength} of {TITLE_MAX} characters
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor={ids.body} className="text-sm font-semibold">
                Message
              </label>
              <textarea
                id={ids.body}
                value={fields.body}
                onChange={(event) => update("body", event.target.value)}
                rows={6}
                maxLength={BODY_MAX * 2}
                aria-invalid={invalid("body")}
                aria-describedby={ids.bodyCount}
                className={cn(input, "resize-y leading-6")}
              />
              <p id={ids.bodyCount} className={cn("text-xs", bodyLength > BODY_MAX ? "text-(--ed-danger)" : "text-(--ed-text-2)")}>
                Plain text; blank lines start a new paragraph. {bodyLength.toLocaleString("en-US")} of {BODY_MAX.toLocaleString("en-US")} characters
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor={ids.href} className="text-sm font-semibold">
                  Link <span className="font-normal text-(--ed-text-2)">(optional)</span>
                </label>
                <input
                  id={ids.href}
                  value={fields.href}
                  onChange={(event) => update("href", event.target.value)}
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="/dashboard/explore"
                  aria-invalid={invalid("href")}
                  aria-describedby={ids.hrefHint}
                  className={input}
                />
                <p id={ids.hrefHint} className="text-xs text-(--ed-text-2)">
                  A path on this site, or a full https:// address.
                </p>
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor={ids.linkLabel} className="text-sm font-semibold">
                  Link text <span className="font-normal text-(--ed-text-2)">(optional)</span>
                </label>
                <input
                  id={ids.linkLabel}
                  value={fields.linkLabel}
                  onChange={(event) => update("linkLabel", event.target.value)}
                  maxLength={LINK_LABEL_MAX * 2}
                  placeholder="Open"
                  aria-invalid={invalid("linkLabel")}
                  aria-describedby={ids.labelHint}
                  className={input}
                />
                <p id={ids.labelHint} className="text-xs text-(--ed-text-2)">
                  Up to {LINK_LABEL_MAX} characters. Shows as “Open” when empty.
                </p>
              </div>
            </div>

            {error ? (
              <p id={ids.err} role="alert" className="rounded-md border border-(--ed-danger) bg-(--ed-danger-bg) px-3 py-2 text-sm text-(--ed-danger)">
                {error}
              </p>
            ) : null}

            {confirming ? (
              <div role="group" aria-labelledby="confirm-heading" className="rounded-md border border-(--ed-warning) bg-(--ed-warning-bg) p-4">
                <p id="confirm-heading" className="text-sm font-semibold text-(--ed-text)">
                  Publish to every member?
                </p>
                <p className="mt-1 text-sm text-(--ed-text-2)">
                  It appears under the bell in every member’s workspace right away. You can withdraw it later, but some members may
                  have read it by then.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button ref={confirmRef} type="button" onClick={onPublish} disabled={pending} className={primaryButton}>
                    {pending ? "Publishing…" : "Publish now"}
                  </button>
                  <button type="button" onClick={() => setConfirming(false)} disabled={pending} className={secondaryButton}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button type="submit" disabled={pending} className={primaryButton}>
                  Publish…
                </button>
                <button type="button" onClick={onSave} disabled={pending || (!dirty && editing.messageId !== null)} className={secondaryButton}>
                  {pending ? "Saving…" : !dirty && editing.messageId !== null ? "Draft saved" : "Save draft"}
                </button>
              </div>
            )}
          </form>
        </section>

        <section aria-labelledby="preview-heading" className="flex flex-col gap-3">
          <h2 id="preview-heading" className="text-lg font-semibold">
            Preview
          </h2>
          <p className="text-sm text-(--ed-text-2)">How the message reads in a member’s inbox. The header panel shows the first two lines.</p>
          <Preview fields={fields} />
        </section>
      </div>

      <section aria-labelledby="messages-heading">
        <h2 id="messages-heading" className="mb-3 text-lg font-semibold">
          Messages
        </h2>
        {rows.length === 0 ? (
          <p className="rounded-lg border border-(--ed-border) bg-(--ed-surface) p-4 text-sm text-(--ed-text-2)">
            Nothing written yet. Drafts and sent messages show here, newest first.
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-(--ed-border) rounded-lg border border-(--ed-border) bg-(--ed-surface)">
            {rows.map((row) => (
              <li key={row.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="font-medium">{row.title}</p>
                  <p className="mt-0.5 text-xs text-(--ed-text-2)">
                    {INBOX_CATEGORY_LABELS[row.category]}
                    {" · "}
                    {row.publishedAt === null ? `Last edited ${formatWhen(row.updatedAt)}` : `Sent ${formatWhen(row.publishedAt)}`}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <span className={cn("rounded-full border px-2 py-0.5 text-xs font-medium", STATUS_STYLE[row.status])}>
                    {STATUS_LABEL[row.status]}
                  </span>
                  {row.status === "draft" ? (
                    <>
                      <button type="button" onClick={() => onEdit(row)} disabled={pending} className={linkButton}>
                        Edit<span className="sr-only"> “{row.title}”</span>
                      </button>
                      <button type="button" onClick={() => onDelete(row)} disabled={pending} className={cn(linkButton, "text-(--ed-danger)")}>
                        Delete<span className="sr-only"> “{row.title}”</span>
                      </button>
                    </>
                  ) : null}
                  {row.status === "published" ? (
                    <button type="button" onClick={() => onWithdraw(row)} disabled={pending} className={cn(linkButton, "text-(--ed-danger)")}>
                      Withdraw<span className="sr-only"> “{row.title}”</span>
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
