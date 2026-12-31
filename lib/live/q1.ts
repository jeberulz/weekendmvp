// Public descriptions only. The operator roster controls which dates have opened.
// IDs are permanent even if the title, delivery method or start time later changes.
export const workshopThemes = {
  "claude-projects": "What can I build with Claude this weekend?",
  "projects-vs-code": "Claude Projects vs Claude Code",
  "builder-choice": "Pick an AI app builder for your weekend MVP",
  "hosting-payments":
    "Compare Lovable and Bolt alternatives for hosting and payments",
  "idea-to-mvp": "Go from idea to MVP around a day job",
};

export type WorkshopTheme = keyof typeof workshopThemes;
export function isWorkshopTheme(value: unknown): value is WorkshopTheme {
  return typeof value === "string" && Object.hasOwn(workshopThemes, value);
}

function saturday(details: {
  id: string;
  theme: WorkshopTheme;
  title: string;
  agendaTitle?: string;
  accent: string;
  outcome: string;
  intro: string;
  takeaways: [string, string, string];
  audience: string;
  prerequisites: string;
  demo: string;
  exercise: string;
  questions: string;
}) {
  const day = details.id.slice(0, 10);
  return {
    ...details,
    agendaTitle: details.agendaTitle ?? details.title,
    startsAt: day + "T15:00:00+00:00",
    endsAt: day + "T16:00:00+00:00",
  };
}

export type WorkshopDetails = ReturnType<typeof saturday>;

export const Q1_SESSIONS = [
  saturday({
    id: "2027-01-16-claude-projects",
    theme: "claude-projects",
    title: "What can I build with Claude? Scope a Sunday demo",
    accent: "Scope a Sunday demo",
    outcome:
      "Turn a piano teacher’s lesson notes into a practice plan, then sketch your own demo.",
    intro:
      "You’ve got Saturday afternoon free and a notes app full of ideas. I’ll show you how I’d use Claude Projects to turn a piano teacher’s lesson notes into a practice plan, then we’ll scope one workflow you could demo by Sunday.",
    takeaways: [
      "One Claude project idea with a specific user and a job to do",
      "A Sunday demo outline that spells out what goes in and what comes out",
      "A first prompt to try with a sample input",
    ],
    audience:
      "You build with AI around a day job and want to pick a first project you can put in front of someone.",
    prerequisites:
      "Bring an idea from your notes app, or use the piano teacher example. Have somewhere to write your demo outline as you follow the host demo.",
    demo: "Compare project ideas and walk through the lesson-notes example.",
    exercise: "Choose your project and sketch the Sunday demo.",
    questions: "Work through scope and prompt questions.",
  }),
  saturday({
    id: "2027-01-23-projects-vs-code",
    agendaTitle: "Claude Projects vs Claude Code",
    theme: "projects-vs-code",
    title: "Claude Projects vs Claude Code · Where should I start?",
    accent: "Where should I start?",
    outcome: "Take one feature from a project brief to a coding task.",
    intro:
      "You’ve described your app in Claude and you’re wondering whether it’s time to open Claude Code. We’ll take one feature through both workflows so you can see where to work out the brief and what it takes to hand that brief over to a build.",
    takeaways: [
      "A decision on where to start with your own idea",
      "A build brief with one user action and a clear result",
      "A handoff checklist covering context, constraints and what counts as done",
    ],
    audience:
      "You’re planning a side project after work and deciding which Claude workflow to open first.",
    prerequisites:
      "Bring a feature idea or use the one from the demo. You can follow the walkthrough and write your brief in a notes app.",
    demo: "Walk through the same feature in Claude Projects and Claude Code.",
    exercise: "Pick your starting workflow and draft the handoff brief.",
    questions: "Bring your workflow and handoff questions.",
  }),
  saturday({
    id: "2027-01-30-builder-choice",
    agendaTitle: "Pick an AI app builder for your weekend MVP",
    theme: "builder-choice",
    title: "Which AI app builder fits a non-technical founder?",
    accent: "a non-technical founder?",
    outcome:
      "Compare free plans using a simple booking flow and draft your first prompt.",
    intro:
      "You’ve got one Saturday to try your idea and already have five builder tabs open. We’ll take a simple booking flow and use it to decide which tool fits, what you can try on a free plan and what would make a paid plan worth it.",
    takeaways: [
      "A shortlist based on what your first version needs to do",
      "A first-choice builder and a note on what would justify paying for a plan",
      "A starter prompt describing one user, one action and one result",
    ],
    audience:
      "You’re a non-technical founder or side-project builder choosing where to start after work.",
    prerequisites:
      "Bring an app idea or a rough sketch of the first screen. You can do the exercise in a notes app while watching the demo.",
    demo: "Compare builders using one booking flow and walk through the plan trade-offs.",
    exercise: "Choose a builder and draft your starter prompt.",
    questions: "Discuss your shortlist and plan questions.",
  }),
  saturday({
    id: "2027-02-06-hosting-payments",
    agendaTitle: "Compare hosting and payment options",
    theme: "hosting-payments",
    title: "Beyond Lovable and Bolt · Hosting and payments",
    accent: "Hosting and payments",
    outcome:
      "Work out where to host your booking page and how to take a deposit.",
    intro:
      "Your prototype takes bookings, and now you need somewhere to host it and a way to take a deposit. We’ll compare Lovable, Bolt.new and alternatives using that example, then map which services your own build would need before it could go live.",
    takeaways: [
      "A shortlist of builders that fit your hosting and payment needs",
      "A map of what each option covers and which services you’d need to connect",
      "A checklist for testing a hosted page and a payment flow before sharing them",
    ],
    audience:
      "You’re building after work and need to decide how a small app will go live and take payments.",
    prerequisites:
      "Bring an idea for an app that needs a public link or a way to take payment. You can map the setup on paper or in a notes app.",
    demo: "Compare hosting and payments using a booking page that takes a deposit.",
    exercise: "Map where your app will run and how a payment will go through.",
    questions: "Work through publishing, checkout and integration questions.",
  }),
  saturday({
    id: "2027-02-13-idea-to-mvp",
    theme: "idea-to-mvp",
    title: "From idea to MVP around a day job",
    accent: "around a day job",
    outcome: "Plan a test you can run in two evenings and a Saturday.",
    intro:
      "You’ve got a couple of evenings and a Saturday, and your first-version list already fills a page. We’ll pick one assumption to test with a real person, then work out what you could build with the time you actually have.",
    takeaways: [
      "One assumption to check and a specific person to check it with",
      "A validation plan with an outreach message and a signal to look for",
      "A first-version build plan split into evening tasks and a Saturday demo",
    ],
    audience:
      "You’re a solo founder with a day job and an idea you’d like to test before committing your weekends to it.",
    prerequisites:
      "Bring one idea and a rough sense of the time you have next week. A calendar and somewhere to take notes are enough for the exercise.",
    demo: "Turn a broad app idea into a validation step and a small build plan.",
    exercise: "Write your test and put the smallest build on your calendar.",
    questions:
      "Talk through who to ask, what to cut and how to use the feedback.",
  }),
  saturday({
    id: "2027-02-20-claude-projects",
    agendaTitle: "Shopify wholesale with Claude Projects",
    theme: "claude-projects",
    title: "Set up Shopify wholesale with Claude Projects",
    accent: "with Claude Projects",
    outcome:
      "Turn product notes into a checklist and spot the missing order details.",
    intro:
      "A shop owner wants to try wholesale and has their product details spread across a spreadsheet and a few emails. I’ll demo a Claude Projects workflow that turns those notes into a setup checklist, with gaps the owner can check before they start configuring the shop.",
    takeaways: [
      "A scoped workflow that turns product and order notes into a wholesale setup checklist",
      "A draft prompt that asks Claude to flag missing decisions, such as minimum order size",
      "A demo script with sample inputs and a way to check the checklist",
    ],
    audience:
      "You’re building with Claude on evenings and weekends and want to try a workflow that helps someone get set up.",
    prerequisites:
      "Bring a setup process you’d like to simplify, or use the sample shop. Use fictional or anonymised notes for the exercise.",
    demo: "Turn sample shop notes into a wholesale setup checklist in Claude Projects.",
    exercise: "Scope your own setup workflow and draft a sample input.",
    questions: "Work through incomplete inputs and ways to check the demo.",
  }),
  saturday({
    id: "2027-02-27-projects-vs-code",
    agendaTitle: "Turn a Claude Project brief into working code",
    theme: "projects-vs-code",
    title: "From Claude Projects to Claude Code · Test your first change",
    accent: "Test your first change",
    outcome:
      "Hand off a form fix and test what happens when a field is left blank.",
    intro:
      "You’ve handed Claude Code a brief and it’s made a change. We’ll take a small fix to a form through that handoff, then check what happens with a blank field and a valid entry so you can tell whether the change did what you asked.",
    takeaways: [
      "A brief narrowed to one change Claude Code can work on",
      "Two checks that show whether the change does what you intended",
      "A plan to make and test your own first change, with a worked example from the live demo",
    ],
    audience:
      "You’re building after work and have a draft brief or a small change you want to turn into a testable task.",
    prerequisites:
      "Bring a draft brief or a small change you want to make. You can follow the live coding demo and write your checks without a local setup.",
    demo: "Hand off a form fix from Claude Projects, make the change in Claude Code and run the checks.",
    exercise: "Write one change request and two checks for it.",
    questions: "Discuss what to do when the result differs from the brief.",
  }),
  saturday({
    id: "2027-03-06-builder-choice",
    agendaTitle: "Choose a stack for your weekend MVP",
    theme: "builder-choice",
    title: "Which tools do you need for a weekend MVP?",
    accent: "for a weekend MVP?",
    outcome:
      "Choose a builder, a place to store data and a way to publish your demo.",
    intro:
      "You’ve picked an app idea, and by Saturday lunch you’re still deciding what should store the data. We’ll take one workflow and choose the builder, storage and publishing setup it needs for a Sunday demo.",
    takeaways: [
      "A stack that covers the first user action, the data it needs and where it will run",
      "A note on which parts your builder can handle and which need a separate service",
      "A Saturday-to-Sunday build sequence with a demo check at the end",
    ],
    audience:
      "You build around a day job and have an MVP idea you’d like to scope before choosing the tools.",
    prerequisites:
      "Bring an MVP idea and jot down what a user needs to do and what the app needs to remember. You can use the example if you’re still choosing an idea.",
    demo: "Compare stack options for a small request tracker.",
    exercise: "Pick a stack and put the build steps in order.",
    questions: "Work through setup, data and publishing questions.",
  }),
  saturday({
    id: "2027-03-13-hosting-payments",
    agendaTitle: "Launch a lead capture page with Bolt",
    theme: "hosting-payments",
    title: "Build a lead capture page with Bolt.new",
    accent: "with Bolt.new",
    outcome: "Trace an enquiry from the submit button to your inbox.",
    intro:
      "You’ve got a landing page draft, but where does the enquiry go when someone presses submit? We’ll use Bolt.new to walk through a lead-gen page and map what it takes to publish it and see the first test enquiry arrive.",
    takeaways: [
      "A one-page brief with an audience, an offer and a lead form",
      "A go-live map covering hosting, domain, form delivery and where payment would fit if the offer needs it",
      "An end-to-end check from opening the public page to receiving a test enquiry",
    ],
    audience:
      "You’re building a landing page after work and want a way to collect enquiries for an idea or service.",
    prerequisites:
      "Bring an offer you could put on one page and decide where you’d like enquiries to land. You can sketch both during the demo.",
    demo: "Walk through a Bolt.new lead-gen page and trace a test submission.",
    exercise: "Scope your own page and map where an enquiry goes.",
    questions:
      "Discuss hosting, form delivery and adding a deposit if your offer needs one.",
  }),
  saturday({
    id: "2027-03-20-idea-to-mvp",
    agendaTitle: "Test whether people will pay for your idea",
    theme: "idea-to-mvp",
    title: "Test a creator business idea before you build",
    accent: "before you build",
    outcome:
      "Write a pitch for a paid workshop and decide what would count as demand.",
    intro:
      "You’ve sketched a paid workshop in your notes app and you’re wondering whether anyone would sign up. We’ll turn that idea into one test you can run after work, with a clear ask and a way to decide what to do when people reply.",
    takeaways: [
      "A hypothesis that names your audience, the offer and the action you expect",
      "One test you can run this week, with a draft message and a response to look for",
      "A decision rule for whether to build a first version, change the offer or try another audience",
    ],
    audience:
      "You have a day job and want to test a creator business idea, such as a workshop, newsletter or digital product.",
    prerequisites:
      "Bring a creator business idea and a note on who it’s for. You can practise with the workshop example if yours is still taking shape.",
    demo: "Turn a paid workshop idea into one test of demand.",
    exercise:
      "Draft your ask and decide what response would move the idea forward.",
    questions: "Work through how to read replies and choose a next step.",
  }),
  saturday({
    id: "2027-03-27-claude-projects",
    agendaTitle: "Turn freelance enquiries into briefs",
    theme: "claude-projects",
    title: "Turn freelance enquiries into briefs with Claude Projects",
    accent: "with Claude Projects",
    outcome:
      "Find the gaps in a client request and draft the questions to send back.",
    intro:
      "A freelance enquiry lands on Friday with a deadline and half the brief missing. I’ll demo a weekend-sized Claude Projects workflow that pulls out what’s clear, flags the gaps and drafts the questions you’d send before taking the job.",
    takeaways: [
      "A worked example that turns a messy enquiry into a usable brief and follow-up questions",
      "A prompt for your own intake workflow, plus two sample inputs to try",
      "A short demo script that shows how the workflow handles an incomplete enquiry",
    ],
    audience:
      "You build with AI on evenings and weekends and want to practise demoing a small workflow from input to result.",
    prerequisites:
      "Bring a fictional or anonymised request from a workflow you know, or use the freelance example. Have somewhere to draft your prompt and demo script.",
    demo: "Run two sample enquiries through Claude Projects and review the output.",
    exercise: "Draft your own intake prompt and rehearse what you’d show.",
    questions:
      "Discuss unclear inputs, output checks and what your demo needs to cover.",
  }),
] as const;
