/**
 * Client-side helper for the Beehiiv subscribe endpoint (/api/subscribe).
 *
 * The automation allowlist mirrors api/subscribe.js ALLOWED_AUTOMATIONS —
 * the paid-cohort automation is intentionally absent (server-only via the
 * Stripe webhook). Typing `AllowedAutomationId` as a closed union makes it
 * impossible to instantiate a signup surface with a non-allowlisted
 * automation at compile time.
 */

/** Default/long-running Weekend MVP welcome flow (starter kit). */
export const DEFAULT_AUTOMATION_ID =
  "aut_50201ecc-8641-43dc-811b-313be270594b" as const;

/** Ship.able workshop waitlist. */
export const SHIPABLE_WAITLIST_AUTOMATION_ID =
  "aut_b55c6b1e-330b-4768-b44a-30e9e07ae92a" as const;

/** The 5-to-9 Starter 5-day guide automation. */
export const GUIDE_AUTOMATION_ID =
  "aut_ccd70ec4-dff3-4a10-8d26-290cb7fa9bc2" as const;

/** The Proof of Work download automation. */
export const PROOF_OF_WORK_AUTOMATION_ID =
  "aut_de485adc-9924-4b55-a1b3-fa1b8599d6c0" as const;

/** Subscriber tag applied to Grok Bot masterclass waitlist signups. */
export const GROK_BOT_MASTERCLASS_WAITLIST_TAG =
  "grok-bot-masterclass-waitlist" as const;

/** Tags a caller may request via /api/subscribe (allowlisted server-side). */
export type AllowedTag = typeof GROK_BOT_MASTERCLASS_WAITLIST_TAG;

export type AllowedAutomationId =
  | typeof DEFAULT_AUTOMATION_ID
  | typeof SHIPABLE_WAITLIST_AUTOMATION_ID
  | typeof GUIDE_AUTOMATION_ID
  | typeof PROOF_OF_WORK_AUTOMATION_ID;

export type SubscribeParams = {
  email: string;
  firstName?: string;
  automationIds?: AllowedAutomationId[];
  utmCampaign?: string;
  utmSource?: string;
  /** Allowlisted subscriber tag names to apply after enrollment. */
  tags?: AllowedTag[];
};

export type SubscribeResult = {
  ok: boolean;
  message: string;
  status?: number;
  /**
   * Whether the requested tags were applied. Undefined when no tags were
   * requested. Callers whose flow depends on the tag must treat false as a
   * failure even when ok is true.
   */
  tagsApplied?: boolean;
};

/**
 * POST a subscription to /api/subscribe.
 *
 * Per BEEHIIV_CURSOR_RULES.md, the response is read as text before JSON
 * parsing so HTML error pages and empty bodies do not throw.
 */
export async function subscribeViaApi({
  email,
  firstName,
  automationIds,
  utmCampaign,
  utmSource,
  tags,
}: SubscribeParams): Promise<SubscribeResult> {
  try {
    const response = await fetch("/api/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        ...(firstName ? { first_name: firstName } : {}),
        // Send the key whenever the caller explicitly passed a list —
        // including an explicitly empty one ("no automation", used by
        // tag-only waitlists). Only `undefined` (caller said nothing)
        // omits it, which keeps the route's default welcome automation.
        ...(automationIds !== undefined ? { automation_ids: automationIds } : {}),
        ...(utmCampaign ? { utm_campaign: utmCampaign } : {}),
        ...(utmSource ? { utm_source: utmSource } : {}),
        ...(tags && tags.length > 0 ? { tags } : {}),
      }),
    });

    const text = await response.text();
    let data: { error?: string; message?: string; tags_applied?: boolean } = {};
    try {
      if (text) data = JSON.parse(text) as typeof data;
    } catch {
      data = {};
    }

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        message:
          data.message ||
          data.error ||
          "Unable to process subscription. Please try again later.",
      };
    }

    return {
      ok: true,
      message: "Subscribed successfully.",
      ...(typeof data.tags_applied === "boolean" ? { tagsApplied: data.tags_applied } : {}),
    };
  } catch {
    return {
      ok: false,
      message: "Network error. Please check your connection and try again.",
    };
  }
}
