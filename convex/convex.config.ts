import rateLimiter from "@convex-dev/rate-limiter/convex.config";
import resend from "@convex-dev/resend/convex.config";
import shardedCounter from "@convex-dev/sharded-counter/convex.config";
import workflow from "@convex-dev/workflow/convex.config";
import workpool from "@convex-dev/workpool/convex.config";
import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  env: {
    PLATFORM_BILLING_BRIDGE_SECRET: v.string(),
    // WP64-S1. Signs the legacy ship·able payment log hand-off. Optional so a
    // deploy without it boots; `paymentsBridge.accept` fails closed when it is
    // unset or under 32 characters. Set it in Convex before Vercel.
    LEGACY_PAYMENTS_BRIDGE_SECRET: v.optional(v.string()),
    // WP64-S3. Signs the membership checkout hand-off from the Next routes.
    // Optional so a deploy without it boots; `membership/provider.accept`
    // fails closed when it is unset or under 32 characters.
    MEMBERSHIP_BILLING_BRIDGE_SECRET: v.optional(v.string()),
    // Live Build-Along seat counter hand-off from `/api/live/webhook`.
    // Optional so deploys boot without it; the bridge fails closed when unset.
    LIVE_WORKSHOP_BILLING_BRIDGE_SECRET: v.optional(v.string()),
    // Free Live registrations and their dedicated transactional sender.
    LIVE_REGISTER_SECRET: v.optional(v.string()),
    LIVE_REGISTRATION_ENABLED: v.optional(v.string()),
    LIVE_RESEND_API_KEY: v.optional(v.string()),
    LIVE_RESEND_FROM: v.optional(v.string()),
    BEEHIIV_API_KEY: v.optional(v.string()),
    BEEHIIV_PUBLICATION_ID: v.optional(v.string()),
    LIVE_BEEHIIV_AUTOMATIONS: v.optional(v.string()),
    // WP27-S2. Gates anonymous preview generation so the Next.js route,
    // which is the only place a client IP is observable and therefore the
    // only place a per-IP limit can be applied, is the sole path to artifact
    // creation. Without it the generation mutation is directly callable and
    // the rate limit is trivially bypassable. Optional so that existing
    // local and CI deployments keep booting; generation fails closed when it
    // is unset rather than running unprotected.
    PLATFORM_PREVIEW_BRIDGE_SECRET: v.optional(v.string()),
    // WP78-S4c. Authenticates the tenant lead hand-off from Next; optional
    // so existing deployments boot, while lead writes fail closed if unset.
    TENANT_LEAD_BRIDGE_SECRET: v.optional(v.string()),
    // WP78-S4e1. Explicit business deletion requests remain dormant until
    // the due worker and founder-facing action are reviewed together.
    TENANT_LEAD_DELETE_REQUESTS_ENABLED: v.optional(v.string()),
    // WP46-E4a. The owner's sign-in email, read only by the internal
    // `admin/superAdmin:bootstrapOwner` mutation to bind the super-admin
    // capability to that verified account's user ID. Deployment configuration
    // only — never committed, never compared at request time. Optional: with
    // it unset, bootstrap refuses and the editorial workspace stays closed.
    SUPER_ADMIN_BOOTSTRAP_EMAIL: v.optional(v.string()),
    // WP46-E7. Release settings stay optional while publication is disabled;
    // the worker refuses to advance a release until the target is configured.
    EDITORIAL_PUBLIC_SITE_URL: v.optional(v.string()),
    EDITORIAL_READER_COMMIT: v.optional(v.string()),
    // Only isolated, non-serving cloud restore drills may set these values.
    // The worker requires an exact backend match before sending the bypass
    // token to a protected, pinned Vercel deployment.
    EDITORIAL_STAGING_BACKEND_URL: v.optional(v.string()),
    EDITORIAL_STAGING_BYPASS_SECRET: v.optional(v.string()),
    // WP78: fail-closed tenant takedown synchronization. Optional while the
    // publishing feature remains off and provider objects are not configured.
    TENANT_GLOBAL_CONFIG: v.optional(v.string()),
    TENANT_GLOBAL_CONFIG_ID: v.optional(v.string()),
    TENANT_GLOBAL_CONFIG_WRITE_TOKEN: v.optional(v.string()),
    TENANT_GLOBAL_CONFIG_TEAM_ID: v.optional(v.string()),
    // WP79: tenant mail uses a separate Resend project and verified domain.
    // Explicit values prevent the component from falling back to auth mail.
    TENANT_RESEND_API_KEY: v.optional(v.string()),
    TENANT_RESEND_WEBHOOK_SECRET: v.optional(v.string()),
    TENANT_RESEND_FROM: v.optional(v.string()),
    TENANT_EMAIL_LIVE_ENABLED: v.optional(v.string()),
  },
});

// WP27-S2. Per the Convex guidelines, hand-rolled counters race under
// concurrency and lose quota when a mutation fails. Anonymous preview
// generation is the one endpoint a stranger can drive, so it uses the
// component rather than a bespoke window scan.
app.use(rateLimiter);
// WP70-S1: mount all Phase 1 runtime components together while the workspace
// switches remain off. The crew workpool is reserved for later WP75 jobs.
app.use(workflow);
app.use(workpool, { name: "crewWorkpool" });
app.use(shardedCounter);
app.use(resend);
// Resend batches share credentials and retry settings within each mount.
app.use(resend, { name: "ownerSpendResend" });

export default app;
