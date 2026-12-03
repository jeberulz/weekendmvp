"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useEffect, useRef } from "react";
import { api } from "@/convex/_generated/api";
import { useConsent } from "@/components/consent/ConsentProvider";
import { readFirstTouch } from "@/components/consent/FirstTouchCapture";
import { QuietErrorBoundary, WhenConvexReady } from "@/components/platform/client-gates";
import { useAnalyticsReady } from "@/components/workspace/feedback/useAnalyticsReady";
import {
  SIGNUP_METHOD_KEY,
  trackWorkspaceEventOnce,
  type SignupMethod,
} from "@/lib/track";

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
  const { consent, hasAnalyticsConsent } = useConsent();
  const ready = useAnalyticsReady();
  const { isAuthenticated } = useConvexAuth();
  const enabled = consent === true && ready && isAuthenticated;
  const user = useQuery(api.currentUser.requireCurrent, enabled ? {} : "skip");
  const userId = enabled ? user?.id : undefined;
  const recordSignup = useMutation(api.attribution.recordSignup);
  const attempted = useRef<typeof userId>(undefined);

  useEffect(() => {
    if (!userId || attempted.current === userId) return;
    attempted.current = userId;
    const method = readSignupMethod();
    async function record(scope: string) {
      const attribution = await readFirstTouch();
      if (!hasAnalyticsConsent()) {
        attempted.current = undefined;
        return;
      }
      const { firstTime } = await recordSignup(attribution ? { attribution } : {});
      // A newsletter redirect can unmount this tracker during the mutation.
      // Check the current choice again before sending the winning response.
      if (!firstTime || !hasAnalyticsConsent()) return;
      const sent = trackWorkspaceEventOnce(scope, {
        name: "sign_up",
        props: { method, first_landing_path: attribution?.firstLandingPath, utm_source: attribution?.utmSource },
      });
      if (sent) consumeSignupMethod();
    }
    void record(userId).catch(() => {
      // Session expiry and transport failures must never interrupt sign-in.
      if (attempted.current === userId) attempted.current = undefined;
    });
  }, [userId, recordSignup, hasAnalyticsConsent]);
  return null;
}

export function SignupTracker() {
  return (
    <WhenConvexReady>
      <QuietErrorBoundary>
        <Live />
      </QuietErrorBoundary>
    </WhenConvexReady>
  );
}
