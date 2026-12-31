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

function saturday(
  id: string,
  theme: WorkshopTheme,
  outcome: string,
  agendaTitle = workshopThemes[theme],
) {
  const day = id.slice(0, 10);
  return {
    id,
    theme,
    title: workshopThemes[theme],
    agendaTitle,
    startsAt: day + "T15:00:00+00:00",
    endsAt: day + "T16:00:00+00:00",
    outcome,
    prerequisites:
      "Bring your idea or use John’s example. Have somewhere to take notes. You can follow the demo and worksheet with just a browser.",
  };
}

export const Q1_SESSIONS = [
  saturday(
    "2027-01-16-claude-projects",
    "claude-projects",
    "Pick one Claude project and scope a workflow you can demo by Sunday.",
  ),
  saturday(
    "2027-01-23-projects-vs-code",
    "projects-vs-code",
    "Decide where to start and write a brief you can hand off to Claude Code.",
  ),
  saturday(
    "2027-01-30-builder-choice",
    "builder-choice",
    "Compare plans, choose a builder and write your first prompt.",
  ),
  saturday(
    "2027-02-06-hosting-payments",
    "hosting-payments",
    "Map what your builder covers and what you need to connect for hosting and payments.",
    "Compare hosting and payment options",
  ),
  saturday(
    "2027-02-13-idea-to-mvp",
    "idea-to-mvp",
    "Pick one assumption to test and sketch a build plan for your evenings.",
    "From idea to MVP around a day job",
  ),
  saturday(
    "2027-02-20-claude-projects",
    "claude-projects",
    "Turn a repeat task into a Claude workflow and plan a two-minute demo.",
    "Build a repeatable Claude workflow",
  ),
  saturday(
    "2027-02-27-projects-vs-code",
    "projects-vs-code",
    "Turn a Claude Project brief into a first tested change in Claude Code.",
    "Turn a Claude Project brief into working code",
  ),
  saturday(
    "2027-03-06-builder-choice",
    "builder-choice",
    "Choose a stack for your weekend MVP and plan the first screen.",
    "Choose a stack for your weekend MVP",
  ),
  saturday(
    "2027-03-13-hosting-payments",
    "hosting-payments",
    "Scope a Bolt.new lead generation page and map what it needs to go live.",
    "Launch a lead capture page with Bolt",
  ),
  saturday(
    "2027-03-20-idea-to-mvp",
    "idea-to-mvp",
    "Design one test to find out if someone will pay for your creator business idea.",
    "Test whether people will pay for your idea",
  ),
  saturday(
    "2027-03-27-claude-projects",
    "claude-projects",
    "Choose one Claude workflow and plan a demo to share with your first tester.",
    "Demo your Claude workflow",
  ),
] as const;
