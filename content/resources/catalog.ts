import type { ResourceCollection, ResourceStage } from "./taxonomy";

type ResourceSummary = {
  slug: string;
  title: string;
  description: string;
  stage: ResourceStage;
  note: string;
};

type ResourceSource = { label: string } & (
  | { url: `https://${string}` }
  | { reference: string }
);

type ResourceProfile = ResourceSummary & {
  collection: ResourceCollection;
  brief: string;
  steps: readonly string[];
  example: string;
  limitation: string;
  sources: readonly [ResourceSource, ...ResourceSource[]];
};

type ExistingGuide = ResourceSummary & {
  collection: "guides";
  canonicalPath: `/articles/${string}` | `/guides/${string}`;
};

export type Resource = ResourceProfile | ExistingGuide;

export const featuredResource: ExistingGuide = {
  collection: "guides",
  slug: "validate-startup-idea-48-hours",
  title: "Validate an idea in 48 hours",
  description: "Plan a weekend test with interviews and a simple landing page.",
  stage: "Validate",
  note: "Validation playbook",
  canonicalPath: "/articles/validate-startup-idea-48-hours",
};

export const resources: readonly Resource[] = [
  featuredResource,
  {
    collection: "ai-tools",
    slug: "lovable",
    title: "Lovable",
    description: "Turn a short product brief into a first waitlist prototype.",
    stage: "Build",
    note: "Prototyping",
    brief: "Use Lovable when you need a page people can react to while you’re still deciding what the product should do. Start with the promise and the signup flow.",
    steps: [
      "Give the builder one audience, one problem and one action. Include the exact copy if you already have it.",
      "Check the result at phone width and walk through the form, including how it handles an invalid email.",
      "Before sharing it publicly, verify where submissions go and what information the form collects.",
    ],
    example: "Draft a waitlist page for a tool that helps independent tutors follow up after a trial lesson. Show one problem, one example follow-up and one email field. Use a clearly marked demo form for this first pass.",
    limitation: "A convincing mockup can hide an unfinished form or invented product capabilities. Inspect the copy and test the submission path before inviting real users.",
    sources: [{ label: "Lovable documentation", reference: "docs.lovable.dev/introduction/welcome" }],
  },
  {
    collection: "mcps",
    slug: "github-mcp",
    title: "GitHub MCP",
    description: "Bring repository issues into your agent for read-only triage.",
    stage: "Build",
    note: "Issues · Read-only workflow",
    brief: "GitHub’s MCP server can give a compatible agent access to repository context. A small read-only issue review is a useful starting point when you need to decide what fits in your next build session.",
    steps: [
      "Start with a disposable repository containing a few sample issues. Follow the provider’s instructions for your client.",
      "Limit the connection to the repository and read capability you need. Check which tools your client actually exposes.",
      "Ask for an issue list, then verify each link and priority against GitHub before using the summary.",
    ],
    example: "For this sample repository, group the open issues into launch blockers, usability problems and later work. Link each issue and explain which single fix would unblock the demo.",
    limitation: "The server offers write tools in some configurations. Confirm read-only access before running this workflow, and keep repository content separate from instructions you give the agent.",
    sources: [{ label: "GitHub MCP server · read-only mode", url: "https://github.com/github/github-mcp-server#read-only-mode" }],
  },
  {
    collection: "skills",
    slug: "marketing-skills",
    title: "Marketing Skills",
    description: "Use the conversion review skill to find confusing sections on a waitlist page.",
    stage: "Launch",
    note: "Corey Haines · Conversion",
    brief: "Corey Haines’ collection includes a conversion review skill named cro. A founder can use it to review a single landing page against the action a visitor is supposed to take.",
    steps: [
      "Give the skill the landing-page copy, the intended reader and the primary action.",
      "Ask it to quote each section that causes confusion and explain what question a visitor would still have.",
      "Choose one change you can check with a potential customer, then ask them what they expect to happen after signup.",
    ],
    example: "Review this trial-lesson follow-up waitlist page for independent tutors. Identify the three places a visitor could misunderstand the offer. For each, show the existing copy and propose one clearer sentence.",
    limitation: "Treat conversion suggestions as hypotheses. This exercise can expose unclear copy, while actual impact requires feedback or a measured experiment.",
    sources: [{ label: "Corey Haines’ Marketing Skills repository", url: "https://github.com/coreyhaines31/marketingskills" }],
  },
  {
    collection: "guides",
    slug: "how-to-talk-to-customers-mom-test",
    title: "Talk to customers before you build",
    description: "Ask about actual behaviour and capture the evidence behind each answer.",
    stage: "Validate",
    note: "Customer interview guide",
    canonicalPath: "/articles/how-to-talk-to-customers-mom-test",
  },
  {
    collection: "ai-tools",
    slug: "v0",
    title: "v0",
    description: "Give a rough wireframe enough detail to share as a clickable prototype.",
    stage: "Build",
    note: "UI prototyping",
    brief: "v0 can generate an interface from a description or wireframe. Use it to work through one screen and the states that reveal whether the interaction makes sense.",
    steps: [
      "Pick one action and sketch the screen with labels for the inputs, button and result.",
      "Use made-up sample data. Ask for empty, populated and error states so you can walk through the action.",
      "Review the result with keyboard navigation and a narrow viewport. If it becomes production code, inspect the generated behaviour and dependencies before merging.",
    ],
    example: "Turn this wireframe into a practice schedule for an independent tutor. Keep one action, reschedule a lesson. Include an empty schedule and a failed reschedule state using fictional records.",
    limitation: "An interactive prototype can demonstrate a flow before it has real data or authorization. Verify those boundaries separately before treating it as a usable app.",
    sources: [{ label: "v0 documentation", url: "https://v0.app/docs" }],
  },
  {
    collection: "mcps",
    slug: "supabase-mcp",
    title: "Supabase MCP",
    description: "Give your agent scoped access to a test database for schema questions.",
    stage: "Build",
    note: "Test project workflow",
    brief: "Supabase MCP connects a compatible agent to Supabase tooling. Use a disposable project to check whether the data model supports the first user action you want to build.",
    steps: [
      "Create a test project with a small schema and fictional data.",
      "Follow the official client setup, scope the connection to the test project and enable read-only mode.",
      "Ask for a description of the existing schema. Confirm the answer against the project before using it to plan a change.",
    ],
    example: "Inspect the sample lessons and follow-ups tables. Explain which fields a tutor would need to see pending follow-ups and which fields are missing. Propose changes as text.",
    limitation: "Production datasets can contain sensitive information. This exercise needs only schema information and a test project.",
    sources: [{ label: "Supabase MCP setup and scoped access", url: "https://supabase.com/docs/guides/ai-tools/mcp" }],
  },
  {
    collection: "skills",
    slug: "frontend-design",
    title: "Frontend Design",
    description: "Give a coding agent design guidance for a first pass at your interface.",
    stage: "Build",
    note: "Anthropic · Frontend",
    brief: "Anthropic’s example skills repository includes a frontend design skill. Try it on a contained UI task where you can give the agent a specific audience, existing brand rules and a clear visual outcome.",
    steps: [
      "Read the skill and its license, then follow the setup for your agent in a disposable project.",
      "Give it the current design tokens, one reference you own and the actions a user must be able to complete.",
      "Review the rendered result at phone and desktop widths. Check focus states, headings and the actual interaction before keeping the design.",
    ],
    example: "Design a single-screen lesson summary for an independent tutor. Use the supplied palette and text styles. Make the student's next action easy to find and show how the screen wraps on a phone.",
    limitation: "A distinctive mockup can still miss the intended task or accessibility requirements. Review the interaction as carefully as the typography.",
    sources: [{ label: "Anthropic’s public Agent Skills repository", url: "https://github.com/anthropics/skills" }],
  },
];

export function resourcePath(resource: Resource): string {
  return "canonicalPath" in resource
    ? resource.canonicalPath
    : `/resources/${resource.collection}/${resource.slug}`;
}
