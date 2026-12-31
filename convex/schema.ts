import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { ratingAnnotationValidator } from "./editorial/ratingAnnotations";
import { ratingContextValidator, ratingScoresValidator } from "./ratingContext";
import { authTables } from "@convex-dev/auth/server";
import {
  approvalRecordValidator,
  attestationRecordValidator,
  auditRecordValidator,
  flagRecordValidator,
  ideaRecordValidator,
  ideaSummaryValidator,
  idempotencyValidator,
  metadataValidator,
  noteRecordValidator,
  releaseRecordValidator,
  resolutionRecordValidator,
  revisionRecordValidator,
  settingsValidator,
  slugValidator,
  submissionKeyValidator,
} from "./editorial/validators";
import {
  billingEventOutcomeValidator,
  foundingCohortValidator,
  foundingSeatValidator,
  membershipTermValidator,
  orderStatusValidator,
  planGrantValidator,
  priceKeyValidator,
  stripeSubscriptionStatusValidator,
  subscriptionTermValidator,
} from "./platform/membership/validators";
import { liveBuildStatusValidator } from "./platform/liveBuildRules";
import { previewTemplateValidator } from "./platform/preview/renderSpec";
import { workspaceTables } from "./schema/workspace";
import { aiTables } from "./schema/ai";
import { growthTables } from "./schema/growth";
import { freeWorkshopTables } from "./live/freeTables";
import { feedbackTables } from "./feedback/tables";
import { notificationTables } from "./notifications/tables";
import {
  auditActorValidator,
  briefStatusValidator,
  documentFormatValidator,
  documentKindValidator,
  firstTouchValidator,
  ledgerReasonValidator,
  projectSourceValidator,
  projectStatusValidator,
  purchaseProviderValidator,
  purchaseStatusValidator,
  siteStatusValidator,
  siteVersionStatusValidator,
  stepStatusValidator,
  stepTypeValidator,
  submissionStatusValidator,
  taskStatusValidator,
  taskTypeValidator,
  workflowRunStatusValidator,
  workflowTypeValidator,
} from "./platform/validators";

// Initial schema (U1) — expanded with queries/indexes in U2 and Convex Auth in
// WP21. The custom users table below intentionally keeps the legacy fields
// optional so existing document IDs and saved_ideas references remain valid.
export default defineSchema({
  ...authTables,
  ...workspaceTables,
  ...aiTables,
  ...growthTables,
  ...freeWorkshopTables,
  ...feedbackTables,
  // WP120: the member notifications inbox. Additive.
  ...notificationTables,
  ideas: defineTable({
    slug: v.string(),
    title: v.string(),
    description: v.string(),
    summary: v.optional(v.string()),
    publishedAt: v.number(),
    category: v.string(),
    buildTime: v.string(),
    revenueGoal: v.string(),
    applicationCategory: v.string(),
    tools: v.array(v.string()),
    audiences: v.array(v.string()),
    source: v.optional(v.string()),
    ratingContext: v.optional(ratingContextValidator),
    scores: v.optional(ratingScoresValidator),
    og: v.optional(
      v.object({
        subject: v.optional(v.string()),
        accent: v.optional(v.string()),
        status: v.optional(v.string()),
      }),
    ),
    provenance: v.optional(v.any()),
    researchLevel: v.optional(v.string()),
    bodyMode: v.union(v.literal("mdx"), v.literal("convex")),
    body: v.optional(v.string()),
    /** E6 public projection. Missing means an unchanged legacy row. */
    editorialVisibility: v.optional(v.union(v.literal("live"), v.literal("removed"))),
  })
    .index("by_slug", ["slug"])
    .index("by_publishedAt", ["publishedAt"])
    .index("by_category_publishedAt", ["category", "publishedAt"])
    .index("by_revenueGoal_publishedAt", ["revenueGoal", "publishedAt"])
    // WP44-S5: full-library search on the dashboard Ideas page. Additive.
    .searchIndex("search_title", { searchField: "title", filterFields: ["category"] })
    .searchIndex("search_description", {
      searchField: "description",
      filterFields: ["category"],
    }),

  catalogue_scorecard_runs: defineTable({
    runId: v.string(), slug: v.string(), ideaId: v.id("ideas"),
    inputHash: v.string(), requestHash: v.string(), appliedStateHash: v.string(),
    priorScores: v.union(ratingScoresValidator, v.null()),
    priorContext: v.union(ratingContextValidator, v.null()),
    priorRun: v.union(v.string(), v.null()),
    evidence: v.array(v.object({ url: v.string(), excerpt: v.string() })),
    rolledBack: v.boolean(),
  }).index("by_run_slug", ["runId", "slug"]),

  catalogue_scorecard_heads: defineTable({
    slug: v.string(), runId: v.string(), inputHash: v.string(),
  }).index("by_slug", ["slug"]),

  /**
   * Indexable tool membership for public hubs. `ideas.tools` is an array, so
   * `byTool` used to `.collect()` every idea. One row per (tool, idea); keep
   * in sync via `ideaFacets.syncIdeaFacets` on every ideas write.
   */
  idea_tools: defineTable({
    tool: v.string(),
    ideaId: v.id("ideas"),
    /** `scores.builder_confidence`, or -1 when unscored — matches byTool sort. */
    builderConfidence: v.number(),
  })
    .index("by_tool_and_confidence", ["tool", "builderConfidence"])
    .index("by_ideaId", ["ideaId"]),

  /** Same pattern as `idea_tools` for audience hubs. */
  idea_audiences: defineTable({
    audience: v.string(),
    ideaId: v.id("ideas"),
    builderConfidence: v.number(),
  })
    .index("by_audience_and_confidence", ["audience", "builderConfidence"])
    .index("by_ideaId", ["ideaId"]),

  articles: defineTable({
    slug: v.string(),
    title: v.string(),
    description: v.string(),
    publishedAt: v.optional(v.number()),
    wordCount: v.optional(v.number()),
    readMinutes: v.optional(v.number()),
    og: v.optional(v.any()),
  })
    .index("by_slug", ["slug"])
    .index("by_publishedAt", ["publishedAt"]),

  newsletter_issues: defineTable({
    slug: v.string(),
    title: v.string(),
    publishedAt: v.number(),
    edition: v.union(v.literal("am"), v.literal("pm")),
    description: v.optional(v.string()),
    og: v.optional(v.any()),
  })
    .index("by_slug", ["slug"])
    .index("by_publishedAt", ["publishedAt"]),

  categories: defineTable({
    slug: v.string(),
    name: v.optional(v.string()),
    displayName: v.optional(v.string()),
    description: v.optional(v.string()),
    icon: v.optional(v.string()),
    color: v.optional(v.string()),
    filters: v.optional(v.any()),
    keywords: v.optional(v.any()),
    traits: v.optional(v.array(v.any())),
    resources: v.optional(v.array(v.any())),
    faqs: v.optional(
      v.array(v.object({ question: v.string(), answer: v.string() })),
    ),
  }).index("by_slug", ["slug"]),

  revenue_goals: defineTable({
    slug: v.string(),
    name: v.optional(v.string()),
    displayName: v.optional(v.string()),
    description: v.optional(v.string()),
    icon: v.optional(v.string()),
    amount: v.optional(v.number()),
    methodology: v.optional(v.string()),
    unitEconomics: v.optional(v.any()),
    filters: v.optional(v.any()),
    keywords: v.optional(v.any()),
    traits: v.optional(v.array(v.any())),
    resources: v.optional(v.array(v.any())),
  }).index("by_slug", ["slug"]),

  audiences: defineTable({
    slug: v.string(),
    name: v.optional(v.string()),
    displayName: v.optional(v.string()),
    description: v.optional(v.string()),
    icon: v.optional(v.string()),
    filters: v.optional(v.any()),
    keywords: v.optional(v.any()),
    traits: v.optional(v.array(v.any())),
    resources: v.optional(v.array(v.any())),
  }).index("by_slug", ["slug"]),

  build_times: defineTable({
    slug: v.string(),
    name: v.optional(v.string()),
    displayName: v.optional(v.string()),
    description: v.optional(v.string()),
    icon: v.optional(v.string()),
    hours: v.optional(v.number()),
    filters: v.optional(v.any()),
    keywords: v.optional(v.any()),
    traits: v.optional(v.array(v.any())),
    resources: v.optional(v.array(v.any())),
  }).index("by_slug", ["slug"]),

  tools: defineTable({
    slug: v.string(),
    name: v.optional(v.string()),
    displayName: v.optional(v.string()),
    description: v.optional(v.string()),
    icon: v.optional(v.string()),
    tagline: v.optional(v.string()),
    logo: v.optional(v.string()),
    url: v.optional(v.string()),
    strengths: v.optional(v.array(v.string())),
    bestFor: v.optional(v.array(v.string())),
    gettingStarted: v.optional(v.array(v.string())),
    keywords: v.optional(v.any()),
    resources: v.optional(v.array(v.any())),
  }).index("by_slug", ["slug"]),

  problems: defineTable({
    slug: v.string(),
    displayName: v.optional(v.string()),
    description: v.optional(v.string()),
    keywords: v.optional(v.any()),
  }).index("by_slug", ["slug"]),

  subscriptions: defineTable({
    email: v.string(),
    normalizedEmail: v.optional(v.string()),
    source: v.string(),
    automationIds: v.array(v.string()),
    utm: v.optional(
      v.object({
        campaign: v.optional(v.string()),
        source: v.optional(v.string()),
        medium: v.optional(v.string()),
      }),
    ),
    beehiivStatus: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_email", ["email"])
    .index("by_normalizedEmail", ["normalizedEmail"])
    .index("by_createdAt", ["createdAt"]),

  account_beehiiv_sync: defineTable({
    signupOptInAt: v.optional(v.number()),
    consentVersion: v.optional(v.union(v.literal("signup-newsletter-v1"), v.literal("settings-newsletter-v1"))),
    settingsDeclinedAt: v.optional(v.number()),
    importSubmitted: v.optional(v.boolean()),
    userId: v.id("users"),
    email: v.string(),
    state: v.union(
      v.literal("pending"), v.literal("processing"), v.literal("synced"),
      v.literal("skipped"), v.literal("failed"),
    ),
    attempts: v.number(),
    updatedAt: v.number(),
    result: v.optional(v.string()),
  }).index("by_user", ["userId"]),

  stripe_events: defineTable({
    stripeEventId: v.string(),
    type: v.string(),
    email: v.optional(v.string()),
    customerId: v.optional(v.string()),
    amount: v.optional(v.number()),
    currency: v.optional(v.string()),
    paymentLinkId: v.optional(v.string()),
    rawPayload: v.optional(v.string()),
    createdAt: v.number(),
  }).index("by_stripeEventId", ["stripeEventId"]),

  // Convex Auth's users table, customized in place for legacy compatibility.
  users: defineTable({
    name: v.optional(v.string()),
    image: v.optional(v.string()),
    email: v.optional(v.string()),
    emailVerificationTime: v.optional(v.number()),
    phone: v.optional(v.string()),
    phoneVerificationTime: v.optional(v.number()),
    isAnonymous: v.optional(v.boolean()),
    tokenIdentifier: v.optional(v.string()),
    displayName: v.optional(v.string()),
    stripeCustomerId: v.optional(v.string()),
    createdAt: v.optional(v.number()),
    // D5: authoritative, irreversible epoch for future account-closure fan-out.
    accountClosureRequestedAt: v.optional(v.number()),
    /** Optional signup attribution (e.g. live-buildalong). Set once, never overwritten. */
    signupSrc: v.optional(v.string()),
    // Consented signup attribution, claimed atomically by attribution.recordSignup.
    ...firstTouchValidator.fields,
    firstTouchRecordedAt: v.optional(v.number()),
    /** Operator-controlled commercial access for the platform owner's account. */
    platformOwnerAccess: v.optional(v.object({
      enabled: v.boolean(),
      bypassAiBudget: v.boolean(),
      updatedAt: v.number(),
    })),
  })
    // `email` and `phone` are required exact names for Convex Auth internals.
    .index("email", ["email"])
    .index("phone", ["phone"])
    .index("by_token", ["tokenIdentifier"]),

  member_activity: defineTable({
    ownerId: v.id("users"),
    lastSeen: v.number(),
    views: v.number(),
    focusedMs: v.number(),
    recent: v.array(v.object({
      key: v.string(), page: v.string(), started: v.number(), focusedMs: v.number(),
    })),
  }).index("by_ownerId", ["ownerId"]).index("by_lastSeen", ["lastSeen"]),

  saved_ideas: defineTable({
    userId: v.id("users"),
    ideaId: v.id("ideas"),
    savedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_user_idea", ["userId", "ideaId"]),

  /**
   * Idea 4 — visitor idea requests & voting. Purely additive: nothing else
   * reads these tables yet. `submitterKey` is `user:<subject>` for a signed-in
   * visitor or `anon:<random-id>` for an anonymous one — never a raw IP or
   * email. `voteCount` is denormalised by `convex/ideaRequests.toggleVote`
   * so the public list never counts votes per row. `status` is the handoff
   * point for the engine's Stage-0 Suggest step (see
   * `convex/ideaRequests.listForSuggest`); the engine does not write here.
   */
  idea_requests: defineTable({
    title: v.string(),
    /** Lowercased, whitespace-collapsed title — the dedupe key. */
    normalizedTitle: v.string(),
    /** One line: who it is for and what problem it solves. */
    problem: v.string(),
    category: v.optional(v.string()),
    submitterKey: v.string(),
    voteCount: v.number(),
    status: v.union(
      v.literal("open"),
      v.literal("in_research"),
      v.literal("published"),
      v.literal("declined"),
    ),
  })
    .index("by_voteCount", ["voteCount"])
    .index("by_normalizedTitle", ["normalizedTitle"])
    .index("by_status_voteCount", ["status", "voteCount"])
    .index("by_submitterKey", ["submitterKey"]),

  /** One row per (request, voter). `voterKey` mirrors `submitterKey`. */
  idea_request_votes: defineTable({
    requestId: v.id("idea_requests"),
    voterKey: v.string(),
  })
    .index("by_requestId_and_voterKey", ["requestId", "voterKey"])
    .index("by_requestId", ["requestId"])
    .index("by_voterKey", ["voterKey"]),

  projects: defineTable({
    ownerId: v.id("users"),
    workspace: v.optional(v.object({
      version: v.literal(1),
      name: v.string(),
      slug: v.string(),
      ideaSlug: v.optional(v.string()),
      ownIdeaText: v.optional(v.string()),
      platform: v.string(),
      commercialModel: v.string(),
      goal: v.string(),
      partner: v.object({ personality: v.string(), name: v.string() }),
      wizardSessionId: v.id("wizard_sessions"),
      createdVia: v.literal("wizard"),
    })),
    source: projectSourceValidator,
    sourceIdeaId: v.optional(v.id("ideas")),
    title: v.string(),
    status: projectStatusValidator,
    idempotencyKey: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
    archivedAt: v.optional(v.number()),
    // D5: set only by explicit Delete business or account closure, never archive.
    deletionRequestedAt: v.optional(v.number()),
  })
    .index("by_ownerId", ["ownerId"])
    .index("by_ownerId_and_updatedAt", ["ownerId", "updatedAt"])
    .index("by_ownerId_and_status_and_updatedAt", [
      "ownerId",
      "status",
      "updatedAt",
    ])
    .index("by_ownerId_and_idempotencyKey", ["ownerId", "idempotencyKey"])
    .index("by_ownerId_and_sourceIdeaId", ["ownerId", "sourceIdeaId"])
    .index("by_ownerId_and_sourceIdeaId_and_archivedAt", [
      "ownerId",
      "sourceIdeaId",
      "archivedAt",
    ])
    .index("by_ownerId_and_workspaceSlug", ["ownerId", "workspace.slug"]),

  briefs: defineTable({
    ownerId: v.id("users"),
    projectId: v.id("projects"),
    status: briefStatusValidator,
    revision: v.int64(),
    documentId: v.optional(v.id("documents")),
    createdAt: v.number(),
    updatedAt: v.number(),
    archivedAt: v.optional(v.number()),
  })
    .index("by_projectId_and_status_and_updatedAt", [
      "projectId",
      "status",
      "updatedAt",
    ])
    .index("by_ownerId_and_projectId_and_revision", [
      "ownerId",
      "projectId",
      "revision",
    ]),

  submissions: defineTable({
    ownerId: v.id("users"),
    projectId: v.id("projects"),
    status: submissionStatusValidator,
    idempotencyKey: v.string(),
    payload: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
    archivedAt: v.optional(v.number()),
  })
    .index("by_ownerId_and_idempotencyKey", ["ownerId", "idempotencyKey"])
    .index("by_projectId_and_status_and_createdAt", [
      "projectId",
      "status",
      "createdAt",
    ]),

  idea_intents: defineTable({
    ownerId: v.id("users"),
    saveVersion: v.optional(v.number()),
    ideaId: v.id("ideas"),
    saved: v.boolean(),
    interested: v.boolean(),
    updatedAt: v.number(),
  })
    .index("by_ownerId_and_ideaId", ["ownerId", "ideaId"])
    .index("by_ownerId_and_updatedAt", ["ownerId", "updatedAt"])
    .index("by_ownerId_and_saved_and_updatedAt", [
      "ownerId",
      "saved",
      "updatedAt",
    ])
    .index("by_ownerId_and_interested_and_updatedAt", [
      "ownerId",
      "interested",
      "updatedAt",
    ]),

  // WP44-S8: setup answers, one row per member. Additive. `dismissed` holds
  // offer card ids for WP44-S12, capped at 50 by the writer.
  user_preferences: defineTable({
    ownerId: v.id("users"),
    tools: v.array(v.string()),
    weeklyHours: v.optional(
      v.union(v.literal("8"), v.literal("12"), v.literal("20"), v.literal("more")),
    ),
    goal: v.optional(
      v.union(
        v.literal("side-income"),
        v.literal("learn"),
        v.literal("portfolio"),
        v.literal("replace-job"),
      ),
    ),
    onboardedAt: v.optional(v.number()),
    skippedAt: v.optional(v.number()),
    dismissed: v.optional(v.array(v.string())),
    updatedAt: v.number(),
  }).index("by_ownerId", ["ownerId"]),

  // WP118: the member's chosen profile avatar, one row per account. Additive.
  // No row means the default: the Google photo when one is on file, else none.
  // `storageId` is set only while `source` is "upload"; a source change deletes
  // the earlier file, so an account holds at most one avatar file.
  profile_avatars: defineTable({
    userId: v.id("users"),
    source: v.union(v.literal("upload"), v.literal("google"), v.literal("none")),
    storageId: v.optional(v.id("_storage")),
    updatedAt: v.number(),
  }).index("by_userId", ["userId"]),

  // WP44-S9: one row per weekend plan. Additive. `steps` lists checked
  // steps only, bounded by the fixed step list in platform/weekendSteps.ts.
  weekend_plans: defineTable({
    ownerId: v.id("users"),
    ideaId: v.id("ideas"),
    status: v.union(v.literal("active"), v.literal("done"), v.literal("archived")),
    steps: v.array(v.object({ key: v.string(), doneAt: v.number() })),
    coreFeature: v.optional(v.string()),
    liveUrl: v.optional(v.string()),
    startedAt: v.number(),
    updatedAt: v.number(),
    completedAt: v.optional(v.number()),
    archivedAt: v.optional(v.number()),
  })
    .index("by_ownerId_and_status_and_updatedAt", ["ownerId", "status", "updatedAt"])
    .index("by_ownerId_and_ideaId", ["ownerId", "ideaId"])
    .index("by_ownerId_and_ideaId_and_status", ["ownerId", "ideaId", "status"]),

  // WP44-S11 (schema writer #4, additive). Builder's Hub collections and
  // private notes. Items live in their own table, never in an array field.
  collections: defineTable({
    deletedAt: v.optional(v.number()),
    ownerId: v.id("users"),
    name: v.string(),
    /** Kept in step with collection_items by the mutations, so lists never count rows. */
    itemCount: v.number(),
    updatedAt: v.number(),
  })
    .index("by_ownerId_and_updatedAt", ["ownerId", "updatedAt"])
    .index("by_ownerId_and_deletedAt_and_updatedAt", ["ownerId", "deletedAt", "updatedAt"]),

  collection_items: defineTable({
    deletedAt: v.optional(v.number()),
    ownerId: v.id("users"),
    collectionId: v.id("collections"),
    ideaId: v.id("ideas"),
    addedAt: v.number(),
  })
    .index("by_collectionId_and_addedAt", ["collectionId", "addedAt"])
    .index("by_collectionId_and_deletedAt_and_addedAt", ["collectionId", "deletedAt", "addedAt"])
    .index("by_collectionId_and_ideaId", ["collectionId", "ideaId"])
    .index("by_ownerId_and_ideaId", ["ownerId", "ideaId"]),

  idea_notes: defineTable({
    deletedAt: v.optional(v.number()),
    ownerId: v.id("users"),
    ideaId: v.id("ideas"),
    body: v.string(),
    updatedAt: v.number(),
  }).index("by_ownerId_and_ideaId", ["ownerId", "ideaId"]),

  tasks: defineTable({
    ownerId: v.id("users"),
    projectId: v.id("projects"),
    type: taskTypeValidator,
    status: taskStatusValidator,
    title: v.string(),
    employeeKey: v.optional(v.string()),
    creditCost: v.optional(v.int64()),
    changeRound: v.optional(v.int64()),
    revisionOfTaskId: v.optional(v.id("tasks")),
    revisionNote: v.optional(v.string()),
    requiresBrandDocumentId: v.optional(v.id("documents")),
    landingBrief: v.optional(v.object({
      blueprintId: v.id("documents"),
      brandKitId: v.id("documents"),
      irisAnswer: v.optional(v.string()),
    })),
    emailHandoff: v.optional(v.object({
      state: v.union(v.literal("requested"), v.literal("queued"), v.literal("spend_required"), v.literal("not_available")),
      note: v.optional(v.string()),
      taskId: v.optional(v.id("tasks")),
      approvalId: v.optional(v.id("approvals")),
      reason: v.optional(v.string()),
    })),
    crewFailureReason: v.optional(v.string()),
    approvalId: v.optional(v.id("approvals")),
    jobKey: v.optional(v.string()),
    idempotencyKey: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
    archivedAt: v.optional(v.number()),
  })
    .index("by_ownerId_and_idempotencyKey", ["ownerId", "idempotencyKey"])
    .index("by_ownerId_and_jobKey", ["ownerId", "jobKey"])
    .index("by_projectId_and_createdAt", ["projectId", "createdAt"])
    .index("by_projectId_and_status_and_createdAt", [
      "projectId",
      "status",
      "createdAt",
    ]),

  task_steps: defineTable({
    ownerId: v.id("users"),
    projectId: v.id("projects"),
    taskId: v.id("tasks"),
    type: stepTypeValidator,
    status: stepStatusValidator,
    position: v.int64(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_taskId_and_position", ["taskId", "position"])
    .index("by_projectId_and_status_and_createdAt", [
      "projectId",
      "status",
      "createdAt",
    ]),

  documents: defineTable({
    ownerId: v.id("users"),
    projectId: v.id("projects"),
    taskId: v.optional(v.id("tasks")),
    kind: documentKindValidator,
    format: documentFormatValidator,
    title: v.string(),
    supersedesDocumentId: v.optional(v.id("documents")),
    briefDocumentId: v.optional(v.id("documents")),
    brandKitDocumentId: v.optional(v.id("documents")),
    changedFields: v.optional(v.array(v.string())),
    schemaVersion: v.optional(v.string()),
    promptRef: v.optional(v.string()),
    body: v.optional(v.string()),
    storageId: v.optional(v.id("_storage")),
    contentSha256: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
    archivedAt: v.optional(v.number()),
  })
    .index("by_projectId_and_updatedAt", ["projectId", "updatedAt"])
    .index("by_projectId_and_kind_and_updatedAt", [
      "projectId",
      "kind",
      "updatedAt",
    ])
    .index("by_taskId_and_createdAt", ["taskId", "createdAt"]),

  document_citations: defineTable({
    ownerId: v.id("users"),
    projectId: v.id("projects"),
    documentId: v.id("documents"),
    position: v.int64(),
    url: v.string(),
    title: v.string(),
    publisher: v.optional(v.string()),
    publishedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_documentId_and_position", ["documentId", "position"])
    .index("by_projectId_and_createdAt", ["projectId", "createdAt"]),

  site_configs: defineTable({
    ownerId: v.id("users"),
    projectId: v.id("projects"),
    status: siteStatusValidator,
    hostname: v.optional(v.string()),
    currentVersionId: v.optional(v.id("site_versions")),
    privateLandingTest: v.optional(v.object({
      versionId: v.id("site_versions"),
      count: v.number(),
      lastReceipt: v.object({ leadId: v.id("leads"), createdAt: v.number() }),
    })),
    takedownAt: v.optional(v.number()),
    takedownReason: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
    archivedAt: v.optional(v.number()),
  })
    .index("by_ownerId_and_projectId", ["ownerId", "projectId"])
    .index("by_hostname", ["hostname"])
    .index("by_ownerId_and_status_and_updatedAt", [
      "ownerId",
      "status",
      "updatedAt",
    ]),

  site_versions: defineTable({
    ownerId: v.id("users"),
    projectId: v.id("projects"),
    siteConfigId: v.id("site_configs"),
    status: siteVersionStatusValidator,
    version: v.int64(),
    documentId: v.optional(v.id("documents")),
    landingSpec: v.optional(v.string()),
    // Crew previews keep their approved art direction even after another brand revision.
    privateLanding: v.optional(v.object({
      blueprintId: v.id("documents"),
      brandKitId: v.id("documents"),
      brandKitSnapshot: v.string(),
    })),
    storageId: v.optional(v.id("_storage")),
    createdAt: v.number(),
    publishedAt: v.optional(v.number()),
    retiredAt: v.optional(v.number()),
  })
    .index("by_documentId", ["documentId"])
    .index("by_siteConfigId_and_version", ["siteConfigId", "version"])
    .index("by_projectId_and_status_and_createdAt", [
      "projectId",
      "status",
      "createdAt",
    ]),

  leads: defineTable({
    ownerId: v.id("users"),
    projectId: v.id("projects"),
    siteConfigId: v.id("site_configs"),
    email: v.optional(v.string()),
    payload: v.optional(v.string()),
    synthetic: v.boolean(),
    privateLandingVersionId: v.optional(v.id("site_versions")),
    privateRequestId: v.optional(v.string()),
    consentText: v.optional(v.string()),
    consentVersion: v.optional(v.string()),
    doubleOptInAt: v.optional(v.number()),
    unsubscribedAt: v.optional(v.number()),
    deletedAt: v.optional(v.number()),
    source: v.optional(v.string()),
    createdAt: v.number(),
    archivedAt: v.optional(v.number()),
  })
    .index("by_projectId_and_createdAt", ["projectId", "createdAt"])
    .index("by_siteConfigId_and_createdAt", ["siteConfigId", "createdAt"])
    .index("by_privateLandingVersionId_and_privateRequestId", ["privateLandingVersionId", "privateRequestId"])
    .index("by_ownerId_and_createdAt", ["ownerId", "createdAt"]),

  audit_events: defineTable({
    ownerId: v.id("users"),
    projectId: v.optional(v.id("projects")),
    actorType: auditActorValidator,
    actorUserId: v.optional(v.id("users")),
    action: v.string(),
    subjectType: v.string(),
    subjectId: v.string(),
    metadata: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_ownerId_and_createdAt", ["ownerId", "createdAt"])
    .index("by_projectId_and_createdAt", ["projectId", "createdAt"]),

  credit_accounts: defineTable({
    ownerId: v.id("users"),
    balance: v.int64(),
    allowanceRemaining: v.optional(v.int64()),
    allowancePeriodEnd: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_ownerId", ["ownerId"]),

  credit_ledger: defineTable({
    ownerId: v.id("users"),
    accountId: v.id("credit_accounts"),
    projectId: v.optional(v.id("projects")),
    purchaseId: v.optional(v.id("purchases")),
    taskId: v.optional(v.id("tasks")),
    reason: ledgerReasonValidator,
    bucket: v.optional(v.union(v.literal("allowance"), v.literal("bonus"))),
    bucketSplit: v.optional(v.object({ allowance: v.int64(), bonus: v.int64() })),
    allowancePeriodEnd: v.optional(v.number()),
    delta: v.int64(),
    balanceAfter: v.int64(),
    idempotencyKey: v.string(),
    provider: v.optional(v.string()),
    providerEventId: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_accountId_and_createdAt", ["accountId", "createdAt"])
    .index("by_ownerId_and_idempotencyKey", ["ownerId", "idempotencyKey"])
    .index("by_provider_and_providerEventId", ["provider", "providerEventId"]),

  purchases: defineTable({
    ownerId: v.id("users"),
    projectId: v.id("projects"),
    provider: purchaseProviderValidator,
    status: purchaseStatusValidator,
    amountMinor: v.int64(),
    currency: v.string(),
    credits: v.int64(),
    idempotencyKey: v.string(),
    providerCheckoutSessionId: v.optional(v.string()),
    providerPaymentIntentId: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_ownerId_and_idempotencyKey", ["ownerId", "idempotencyKey"])
    .index("by_ownerId_and_status_and_createdAt", [
      "ownerId",
      "status",
      "createdAt",
    ])
    .index("by_provider_and_providerCheckoutSessionId", [
      "provider",
      "providerCheckoutSessionId",
    ])
    .index("by_provider_and_providerPaymentIntentId", [
      "provider",
      "providerPaymentIntentId",
    ]),

  workflow_runs: defineTable({
    ownerId: v.id("users"),
    projectId: v.id("projects"),
    taskId: v.optional(v.id("tasks")),
    type: workflowTypeValidator,
    status: workflowRunStatusValidator,
    idempotencyKey: v.string(),
    attempt: v.int64(),
    errorCode: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
    startedAt: v.optional(v.number()),
    completedAt: v.optional(v.number()),
  })
    .index("by_ownerId_and_idempotencyKey", ["ownerId", "idempotencyKey"])
    .index("by_projectId_and_status_and_createdAt", [
      "projectId",
      "status",
      "createdAt",
    ])
    .index("by_taskId_and_createdAt", ["taskId", "createdAt"])
    .index("by_status_and_createdAt", ["status", "createdAt"]),

  /**
   * WP27-S1, additive only (owner ruling 2026-08-06). Every other platform
   * table requires `ownerId`, so an anonymous pre-signup preview had nowhere
   * to live. This table holds that artifact until signup claims it into a
   * real owned project; it is deliberately NOT registered in the WP22
   * owner/project authorization helpers, because its authorization *is* the
   * capability token rather than an owner. No frozen table, validator, or
   * index was modified to add it.
   */
  preview_capabilities: defineTable({
    // SHA-256 of the token. The plaintext exists only in the generating
    // response and the visitor's URL, so a database read can never
    // reconstruct a working preview link.
    tokenHash: v.string(),
    sourceIdeaId: v.id("ideas"),
    templateId: previewTemplateValidator,
    // Serialized SiteRenderSpec. Stored inline rather than in `documents`
    // because that table requires both an owner and a project, neither of
    // which exists before signup.
    renderSpec: v.string(),
    expiresAt: v.number(),
    createdAt: v.number(),
    claimedByUserId: v.optional(v.id("users")),
    claimedProjectId: v.optional(v.id("projects")),
    claimedAt: v.optional(v.number()),
  })
    .index("by_tokenHash", ["tokenHash"])
    .index("by_claimedByUserId_and_createdAt", ["claimedByUserId", "createdAt"])
    .index("by_expiresAt", ["expiresAt"]),

  /**
   * WP46-E4a, additive. The editorial subset of WP38: the one `super_admin`
   * binding (owner ruling 2026-08-06). Written only by the internal
   * bootstrap/revoke mutations in `convex/admin/superAdmin.ts`, which an
   * operator runs with deployment credentials; no public function writes it.
   * Authorization reads the bound user ID, never an email. Revocation keeps
   * the row.
   */
  super_admins: defineTable({
    userId: v.id("users"),
    role: v.literal("super_admin"),
    boundAt: v.number(),
    boundVia: v.literal("deployment_bootstrap"),
    revokedAt: v.optional(v.number()),
    revokedReason: v.optional(v.string()),
  })
    // Active bindings are the rows without `revokedAt`; history never hides them.
    .index("by_userId_and_revokedAt", ["userId", "revokedAt"])
    .index("by_role_and_revokedAt", ["role", "revokedAt"]),

  /**
   * WP46-E4a, additive. Append-only editorial activity: commands, refusals,
   * denied attempts and capability changes. Never holds bodies, tokens or
   * contact details. Ordered by `_creationTime` within each index.
   */
  editorial_audit: defineTable(auditRecordValidator)
    .index("by_ideaId", ["ideaId"])
    .index("by_outcome", ["outcome"])
    .index("by_ideaId_and_outcome", ["ideaId", "outcome"]),

  /*
   * WP46-E4c, additive. The private editorial store. Only the functions in
   * `convex/editorial/**` read or write these tables, and every public one
   * re-checks the super-admin binding first. None of it is public content:
   * the public `ideas` table and the MDX files are untouched, and nothing here
   * changes a public page until the release worker exists (WP46-E6).
   */
  editorial_settings: defineTable(settingsValidator).index("by_key", ["key"]),

  editorial_ideas: defineTable(ideaRecordValidator)
    .index("by_key", ["key"])
    .index("by_lifecycle", ["lifecycle"]),

  editorial_revisions: defineTable(revisionRecordValidator)
    .index("by_key", ["key"])
    .index("by_ideaId_and_number", ["ideaId", "number"]),

  editorial_attestations: defineTable(attestationRecordValidator).index("by_ideaId", ["ideaId"]),
  editorial_flags: defineTable(flagRecordValidator).index("by_ideaId", ["ideaId"]),
  editorial_resolutions: defineTable(resolutionRecordValidator).index("by_ideaId", ["ideaId"]),
  editorial_notes: defineTable(noteRecordValidator).index("by_ideaId", ["ideaId"]),
  editorial_approvals: defineTable(approvalRecordValidator)
    .index("by_ideaId", ["ideaId"])
    .index("by_key", ["key"]),

  editorial_releases: defineTable(releaseRecordValidator)
    .index("by_key", ["key"])
    .index("by_ideaId", ["ideaId"])
    .index("by_state", ["state"]),

  /** Immutable, private until a pointer selects it; no public list/query exposes candidates. */
  editorial_public_versions: defineTable(v.object({
    releaseId: v.string(),
    ideaId: v.string(),
    revisionId: v.string(),
    artifactHash: v.string(),
    title: v.string(),
    markdown: v.string(),
    metadata: metadataValidator,
    stagedAt: v.string(),
  })).index("by_releaseId", ["releaseId"]),

  /** One authoritative per-slug gate. Absence retains an unchanged Git legacy page. */
  editorial_public_pointers: defineTable(v.object({
    slug: v.string(),
    state: v.union(v.literal("released"), v.literal("removed")),
    releaseId: v.union(v.string(), v.null()),
    generation: v.number(),
    firstPublishedAt: v.union(v.string(), v.null()),
    updatedAt: v.string(),
    title: v.union(v.string(), v.null()),
    metadata: v.union(metadataValidator, v.null()),
  })).index("by_slug", ["slug"]),

  editorial_idempotency: defineTable(idempotencyValidator).index("by_storeKey", ["storeKey"]),
  editorial_submissions: defineTable(submissionKeyValidator).index("by_submissionKey", ["submissionKey"]),
  /** Validated contract-v2 input for re-checking private engine revisions (WP46-E5). */
  editorial_engine_records: defineTable(
    v.object({
      ideaId: v.string(),
      submissionId: v.string(),
      recordHash: v.string(),
      recordJson: v.string(),
      envelopeJson: v.string(),
      manifestJson: v.string(),
      createdAt: v.string(),
    }),
  ).index("by_ideaId", ["ideaId"]),

  /** Private, immutable receipt from the supplied-brief writer and critic. */
  editorial_supplied_research: defineTable({
    submissionId: v.string(),
    ideaId: v.string(),
    revisionId: v.string(),
    artifactHash: v.string(),
    recordHash: v.string(),
    recordJson: v.string(),
    ratingAnnotation: v.optional(ratingAnnotationValidator),
    summary: v.object({
      originalText: v.string(),
      assumptions: v.array(v.string()),
      gaps: v.array(v.string()),
      contraryEvidence: v.array(v.string()),
      critique: v.array(v.string()),
    }),
  }).index("by_submissionId", ["submissionId"]).index("by_ideaId", ["ideaId"]).index("by_revisionId", ["revisionId"]),

  editorial_pain_engine_records: defineTable(
    v.object({
      ideaId: v.string(),
      submissionId: v.string(),
      recordHash: v.string(),
      recordJson: v.string(),
      envelopeJson: v.string(),
      manifestJson: v.string(),
      createdAt: v.string(),
    }),
  ).index("by_ideaId", ["ideaId"]),
  editorial_slugs: defineTable(slugValidator).index("by_slug", ["slug"]),
  editorial_idea_summaries: defineTable(ideaSummaryValidator).index("by_ideaKey", ["ideaKey"]),

  /**
   * WP64-S2 (additive, schema writer for this window). Builder's Hub
   * membership. No public function writes these tables: writes come from the
   * signed Stripe bridge (S4) or an operator run. `resolvePlan` reads
   * `plan_grants` and `plan_subscriptions`. Rows that mirror a Stripe object
   * store `livemode`. Grants and seats point at an order, which stores it.
   */
  billing_customers: defineTable({
    ownerId: v.id("users"),
    stripeCustomerId: v.string(),
    livemode: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_ownerId", ["ownerId"])
    .index("by_stripeCustomerId", ["stripeCustomerId"]),

  plan_subscriptions: defineTable({
    ownerId: v.id("users"),
    stripeSubscriptionId: v.string(),
    stripeCustomerId: v.string(),
    term: subscriptionTermValidator,
    status: stripeSubscriptionStatusValidator,
    currentPeriodEnd: v.optional(v.number()),
    cancelAtPeriodEnd: v.boolean(),
    /**
     * When the subscription ended (Stripe `ended_at`), set once the status is
     * `canceled`. Not Stripe `canceled_at`, which is when the member asked.
     */
    canceledAt: v.optional(v.number()),
    /** Set while a dispute on one of its charges is open (O9). */
    disputedAt: v.optional(v.number()),
    /** When Stripe produced the snapshot. An older snapshot never overwrites a newer one. */
    snapshotAt: v.number(),
    updatedAt: v.number(),
    livemode: v.boolean(),
  })
    .index("by_ownerId_and_updatedAt", ["ownerId", "updatedAt"])
    .index("by_stripeSubscriptionId", ["stripeSubscriptionId"])
    .index("by_stripeCustomerId", ["stripeCustomerId"]),

  membership_orders: defineTable({
    ownerId: v.id("users"),
    term: membershipTermValidator,
    priceKey: priceKeyValidator,
    status: orderStatusValidator,
    idempotencyKey: v.string(),
    stripeCheckoutSessionId: v.optional(v.string()),
    stripePaymentIntentId: v.optional(v.string()),
    seatNumber: v.optional(v.number()),
    /** What Stripe charged after tax and currency conversion. Reporting only, never checked. */
    presentedAmountMinor: v.optional(v.number()),
    presentedCurrency: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
    livemode: v.boolean(),
  })
    .index("by_ownerId_and_idempotencyKey", ["ownerId", "idempotencyKey"])
    .index("by_ownerId_and_status_and_createdAt", ["ownerId", "status", "createdAt"])
    .index("by_stripeCheckoutSessionId", ["stripeCheckoutSessionId"])
    .index("by_stripePaymentIntentId", ["stripePaymentIntentId"]),

  plan_grants: defineTable(planGrantValidator)
    .index("by_ownerId", ["ownerId"])
    .index("by_kind_and_seatNumber", ["kind", "seatNumber"]),

  /** 50 rows once seeded, one per seat. Counts read at most 51 rows. */
  founding_seats: defineTable(foundingSeatValidator)
    .index("by_seatNumber", ["seatNumber"])
    .index("by_status_and_seatNumber", ["status", "seatNumber"]),

  /** Exactly-once ledger for membership webhooks. No payloads, emails or amounts. */
  billing_events: defineTable({
    stripeEventId: v.string(),
    type: v.string(),
    livemode: v.boolean(),
    receivedAt: v.number(),
    processedAt: v.optional(v.number()),
    outcome: billingEventOutcomeValidator,
    errorCode: v.optional(v.string()),
  }).index("by_stripeEventId", ["stripeEventId"]),

  /**
   * WP64-S7 (additive, same schema window). Who a founding offer window opens
   * for early. Written only by the operator import (`membership/cohorts`).
   * Stores a hash of the normalized email (`membership/cohortHash.ts`), never
   * the address. `batchId` lets the operator undo one import.
   */
  offer_cohorts: defineTable({
    cohort: foundingCohortValidator,
    emailHash: v.string(),
    importedAt: v.number(),
    batchId: v.string(),
  })
    .index("by_emailHash", ["emailHash"])
    .index("by_cohort_and_emailHash", ["cohort", "emailHash"])
    .index("by_batchId", ["batchId"]),

  /**
   * WP64-S8 (additive, same schema window). One row per live build. Written
   * only by the operator (`platform/liveBuildsOperator`). `status` is
   * flipped by scheduled mutations, so the member query stays clock-free.
   * Links are returned only to Builder's Hub members, and only while open
   * (join) or after the end (replay).
   */
  live_builds: defineTable({
    title: v.string(),
    summary: v.string(),
    startsAt: v.number(),
    durationMin: v.number(),
    status: liveBuildStatusValidator,
    joinUrl: v.optional(v.string()),
    replayUrl: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_startsAt", ["startsAt"])
    .index("by_status_and_startsAt", ["status", "startsAt"]),

  /**
   * Live Build-Along seats (mirrors founding_seats). 20 rows, seeded once.
   * free → reserved (35 min hold) → taken. Never poll from the browser.
   */
  workshop_seats: defineTable({
    eventKey: v.string(),
    seatNumber: v.number(),
    status: v.union(v.literal("free"), v.literal("reserved"), v.literal("taken")),
    ownerId: v.optional(v.id("users")),
    orderId: v.optional(v.id("workshop_orders")),
    reservedUntil: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index("by_eventKey_and_seatNumber", ["eventKey", "seatNumber"])
    .index("by_eventKey_and_status_and_seatNumber", ["eventKey", "status", "seatNumber"]),

  /** Build-Along ticket orders (one per checkout attempt / paid seat). */
  workshop_orders: defineTable({
    eventKey: v.string(),
    ownerId: v.id("users"),
    status: v.union(
      v.literal("pending"),
      v.literal("paid"),
      v.literal("expired"),
      v.literal("refunded"),
    ),
    seatNumber: v.optional(v.number()),
    lookupKey: v.string(),
    priceId: v.optional(v.string()),
    stripeCheckoutSessionId: v.optional(v.string()),
    idempotencyKey: v.string(),
    livemode: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_ownerId_and_idempotencyKey", ["ownerId", "idempotencyKey"])
    .index("by_ownerId_and_status", ["ownerId", "status"])
    .index("by_stripeCheckoutSessionId", ["stripeCheckoutSessionId"])
    .index("by_eventKey_and_status", ["eventKey", "status"]),

  /**
   * Cached public seat tally (one row per event). Pages read this via a
   * tagged Next cache; the webhook / reconcile patch it. Avoids Free I/O
   * burn from per-request seat scans.
   */
  workshop_seat_counts: defineTable({
    eventKey: v.string(),
    sold: v.number(),
    reserved: v.number(),
    free: v.number(),
    updatedAt: v.number(),
  }).index("by_eventKey", ["eventKey"]),
});
