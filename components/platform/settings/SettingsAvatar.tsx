"use client";

import { useAction, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { UserRound } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { AvatarPicture } from "@/components/platform/account/ProfileAvatar";
import { ModuleSkeleton } from "@/components/platform/home/module-states";
import { api } from "@/convex/_generated/api";
import { AvatarPrepareFailure, prepareAvatar } from "@/lib/account/avatar-resize";
import type { AvatarSource } from "@/lib/account/avatar";
import { cn } from "@/lib/utils";

const primaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-[9px] border border-home-ink bg-home-card px-4 text-sm font-medium text-home-ink transition-colors hover:bg-home-sunk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-home-orange-ink disabled:cursor-wait disabled:opacity-60";
const secondaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-[9px] border border-home-rule bg-home-card px-4 text-sm font-medium text-home-ink transition-colors hover:border-home-ink-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-home-orange-ink disabled:cursor-wait disabled:opacity-60";

const SOURCE_COPY: Record<AvatarSource, string> = {
  upload: "Showing the photo you uploaded.",
  google: "Showing your Google photo.",
  none: "No photo. A blank placeholder shows instead.",
};

const PREPARE_COPY: Record<AvatarPrepareFailure["reason"], string> = {
  source_too_large: "That file is over 20 MB. Pick a smaller photo.",
  unreadable: "We couldn’t read that image. Try a JPG, PNG or WebP.",
  encode_failed: "We couldn’t prepare that photo. Try another one.",
};

const SERVER_COPY: Record<string, string> = {
  AVATAR_EMPTY: "We couldn’t use that image. Try a JPG, PNG or WebP.",
  AVATAR_TOO_LARGE: "We couldn’t use that image. Try a JPG, PNG or WebP.",
  AVATAR_UNSUPPORTED_TYPE: "We couldn’t use that image. Try a JPG, PNG or WebP.",
  AVATAR_NO_GOOGLE_PHOTO: "There’s no Google photo on this account. Sign in with Google to use it.",
  UNAUTHENTICATED: "Your session ended. Sign in again to change your photo.",
};

/** A refusal in plain words; never the raw error. */
export function avatarErrorMessage(error: unknown): string {
  if (error instanceof AvatarPrepareFailure) return PREPARE_COPY[error.reason];
  if (error instanceof ConvexError && typeof error.data === "object" && error.data !== null) {
    const data: { code?: unknown; kind?: unknown } = error.data;
    if (data.kind === "RateLimited") return "You’ve changed your photo a lot this hour. Try again later.";
    if (typeof data.code === "string" && SERVER_COPY[data.code]) return SERVER_COPY[data.code];
  }
  return "We couldn’t save your photo. Try again.";
}

type Busy = "upload" | "google" | "remove" | null;

function Placeholder() {
  return (
    <span
      aria-hidden
      className="flex size-20 shrink-0 items-center justify-center rounded-full bg-home-ochre text-home-ochre-ink"
    >
      <UserRound className="size-9" />
    </span>
  );
}

/** WP118: the profile photo controls at the top of the Settings Account card. */
export function SettingsAvatar() {
  const avatar = useQuery(api.account.avatar.current, {});
  const upload = useAction(api.account.avatar.upload);
  const chooseGoogle = useMutation(api.account.avatar.chooseGoogle);
  const removePhoto = useMutation(api.account.avatar.removePhoto);
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadButton = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  // The pressed button may be gone after a change, and it is disabled while
  // saving. Once saving ends, keep focus in the card on the upload button.
  const refocus = useRef(false);
  useEffect(() => {
    if (busy !== null || !refocus.current) return;
    refocus.current = false;
    uploadButton.current?.focus();
  }, [busy]);

  if (avatar === undefined) {
    return <ModuleSkeleton label="Loading profile photo" className="h-20" />;
  }

  async function run(kind: Exclude<Busy, null>, work: () => Promise<unknown>, done: string) {
    setBusy(kind);
    setError("");
    setStatus(kind === "upload" ? "Uploading your photo…" : "Saving…");
    try {
      await work();
      setStatus(done);
      refocus.current = true;
    } catch (failure) {
      setStatus("");
      setError(avatarErrorMessage(failure));
    } finally {
      setBusy(null);
    }
  }

  function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Let the same file be picked again after a failure.
    event.target.value = "";
    if (file === undefined) return;
    void run("upload", async () => upload({ bytes: await prepareAvatar(file) }), "Photo updated.");
  }

  const hasPhoto = avatar.source !== "none";
  const working = busy !== null;

  return (
    <div>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <AvatarPicture url={avatar.url} placeholder={<Placeholder />} className="size-20" />
          <div className="flex min-w-0 flex-col gap-1">
            <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-home-ink-3">Profile photo</p>
            <p className="text-[15px] text-home-ink">{SOURCE_COPY[avatar.source]}</p>
            <p id="profile-photo-help" className="text-sm text-home-ink-3">
              We crop uploads to a square and remove their location data.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            ref={uploadButton}
            type="button"
            disabled={working}
            aria-describedby="profile-photo-help"
            onClick={() => fileInput.current?.click()}
            className={primaryButton}
          >
            {busy === "upload" ? "Uploading…" : avatar.source === "upload" ? "Replace photo" : "Upload photo"}
          </button>
          {avatar.googleAvailable && avatar.source !== "google" ? (
            <button
              type="button"
              disabled={working}
              onClick={() => void run("google", () => chooseGoogle({}), "Now showing your Google photo.")}
              className={secondaryButton}
            >
              {busy === "google" ? "Saving…" : "Use Google photo"}
            </button>
          ) : null}
          {hasPhoto ? (
            <button
              type="button"
              disabled={working}
              onClick={() =>
                void run("remove", () => removePhoto({}), "Photo removed. A blank placeholder shows instead.")
              }
              className={cn(secondaryButton, "text-home-clay-ink")}
            >
              {busy === "remove" ? "Removing…" : "Remove photo"}
            </button>
          ) : null}
          {/* Reached through the button above; `hidden` keeps it out of the tab order. */}
          <input ref={fileInput} type="file" accept="image/*" hidden onChange={onFile} />
        </div>
      </div>

      {/* Always mounted, so screen readers announce each change. */}
      <p role="status" className="text-sm text-home-ink-2 [&:not(:empty)]:mt-3">
        {status}
      </p>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-home-clay-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}
