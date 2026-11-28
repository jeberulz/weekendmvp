"use client";

import { useQuery } from "convex/react";
import { useEffect } from "react";
import { api } from "@/convex/_generated/api";
import { QuietErrorBoundary } from "@/components/platform/client-gates";
import { useAnalyticsReady } from "@/components/workspace/feedback/useAnalyticsReady";
import {
  SIGNUP_METHOD_KEY,
  trackWorkspaceEventOnce,
  type SignupMethod,
} from "@/lib/track";

/**
 * WP109-S1. Fires the `sign_up` event once for a freshly verified account.
 *
 * Why here and not in AuthCard: AuthCard cannot tell a new account from a
 * returning sign-in — both just call `signIn`. The server-derived
 * `emailVerificationTime` can: it is set when the account becomes verified
 * (at OAuth callback, or when a magic link is redeemed). Creation time
 * would be wrong for the email flow, which creates an issuance placeholder
 * row at link-request time.
 *
 * - Fresh means verified within the last hour; older accounts never fire,
 *   so returning logins are excluded by construction.
 * - Once per account per browser (`trackWorkspaceEventOnce` scope key), and
 *   only after analytics consent — a visit before consent does not burn the
 *   shot, because the effect re-runs when `useAnalyticsReady` flips true.
 * - `method` comes from AuthCard's signup-mode stash; a magic link
 *   completed on another device fires without it.
 * - Draws nothing; any failure (expired session, anonymous caller) is
 *   swallowed by the boundary and never takes the page down.
 */
const SIGNUP_FRESH_MS = 60 * 60 * 1000;

function readSignupMethod(): SignupMethod | undefined {
  try {
    const value = window.localStorage.getItem(SIGNUP_METHOD_KEY);
    return value === "google" || value === "email" ? value : undefined;
  } catch {
    return undefined;
  }
}

function consumeSignupMethod(): void {
  try {
    window.localStorage.removeItem(SIGNUP_METHOD_KEY);
  } catch {
    // Private mode or blocked storage: nothing to clean up.
  }
}

function Live() {
  const ready = useAnalyticsReady();
  const user = useQuery(api.currentUser.requireCurrent, {});
  useEffect(() => {
    if (!ready || user === undefined) return;
    const verifiedAt = user.verifiedAt;
    if (verifiedAt === undefined) return;
    const now = Date.now();
    if (verifiedAt > now || now - verifiedAt > SIGNUP_FRESH_MS) return;
    const method = readSignupMethod();
    const sent = trackWorkspaceEventOnce(user.id, {
      name: "sign_up",
      props: method ? { method } : {},
    });
    if (sent) consumeSignupMethod();
  }, [ready, user]);
  return null;
}

export function SignupTracker() {
  return (
    <QuietErrorBoundary>
      <Live />
    </QuietErrorBoundary>
  );
}
