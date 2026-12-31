import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";

export const instant = false;
import type { LucideIcon } from "lucide-react";
import {
  ArrowUpRight,
  Briefcase,
  Calendar,
  Code2,
  HeartHandshake,
  Lightbulb,
  Megaphone,
  MessageCircle,
  Palette,
  Rocket,
  ShieldCheck,
  Sparkles,
  Store,
  Target,
  Terminal,
  TrendingUp,
  User,
  Video,
  Zap,
} from "lucide-react";

import Link from "next/link";

import { Container, Em } from "@/components/home/ui";
import { JsonLd } from "@/components/primitives/JsonLd";
import { NavExternalLink } from "@/components/primitives/NavExternalLink";
import { HubCta } from "@/components/hubs/HubCta";
import { HubFaq, type HubFaqItem } from "@/components/hubs/HubFaq";
import { ideasItemList } from "@/components/hubs/HubIdeasGrid";
import { HubTracker } from "@/components/hubs/HubTracker";
import {
  fetchAudienceReference,
  fetchIdeasByAudience,
} from "@/components/hubs/hub-data";
import { IdeaBrowser } from "@/components/public/IdeaBrowser";
import { LinkTabs } from "@/components/public/LinkTabs";
import { starterHref, workshopHref } from "@/lib/live/workshop-links";
import { PageHeader } from "@/components/public/PageHeader";
import { PublicShell } from "@/components/public/PublicShell";
import { InkBand, KeepBrowsing, SectionHeading } from "@/components/public/Sections";
import { toPublicIdeas } from "@/lib/public/ideas";
import {
  SITE,
  breadcrumbSchema,
  buildGraph,
  collectionPageSchema,
  faqPageSchema,
  organizationSchema,
  personSchema,
  websiteSchema,
} from "@/lib/seo";

const OG_IMAGE = `${SITE}/image/og-image.png`;

/* ------------------------------------------------------------------ */
/* Static audience content — ported from the legacy                    */
/* ideas-for/{slug}/index.html pages (hero copy, "Why X" positioning,  */
/* advantage cards, chips). Convex audiences rows override the          */
/* description/resources at render time when reachable.                */
/* ------------------------------------------------------------------ */

type Advantage = { icon: LucideIcon; title: string; description: string };
type Resource = { title: string; url: string; description: string };

type AudiencePage = {
  slug: string;
  name: string;
  /** Document / og:title (without the " | Weekend MVP" suffix). */
  title: string;
  /** Visible H1; defaults to `title` when omitted. */
  h1?: string;
  metaDescription: string;
  description: string;
  icon: LucideIcon;
  skillChip: string;
  timeChip: string;
  positioning: string;
  advantages: Advantage[];
  resources: Resource[];
  /** Question H2s + answers after "Why {name} Are Uniquely Positioned". */
  faqs?: HubFaqItem[];
  /** Prominent article link(s) under the positioning band (no duplicate H2). */
  articleLinks?: Array<{ href: string; label: string }>;
};

const GENERATED_ADVANTAGE_ICONS: LucideIcon[] = [Sparkles, Target, TrendingUp];

function traitsToAdvantages(traits: string[]): Advantage[] {
  return traits.slice(0, 3).map((trait, i) => ({
    icon: GENERATED_ADVANTAGE_ICONS[i] ?? Sparkles,
    title: trait.split(" ").slice(0, 4).join(" "),
    description: trait,
  }));
}

const AUDIENCE_PAGES: Record<string, AudiencePage> = {
  developers: {
    slug: "developers",
    name: "Developers",
    title: "Startup Ideas for Developers",
    metaDescription:
      "Curated startup ideas perfect for developers. Build technical products, developer tools, and complex applications that leverage your coding skills.",
    description:
      "Ideas that leverage your coding skills. Build technical products, developer tools, and complex applications that non-technical founders can't easily replicate.",
    icon: Terminal,
    skillChip: "Advanced skill level",
    timeChip: "8-12 hours build time",
    positioning:
      "As a developer, you have a massive unfair advantage: you can build your own products. While others need to hire developers, raise capital, or use limited no-code tools, you can turn ideas into reality in a weekend. Your technical skills let you build complex backends, integrate APIs, and create products with real moats.",
    advantages: [
      {
        icon: Code2,
        title: "Build Complex Backends",
        description:
          "Create APIs, databases, and infrastructure that no-code tools can't replicate.",
      },
      {
        icon: Rocket,
        title: "Iterate Quickly",
        description:
          "Ship features fast without dependency on others. Your feedback loop is incredibly tight.",
      },
      {
        icon: Lightbulb,
        title: "Understand Dev Pain Points",
        description:
          "You know what developers need because you live it daily. Build tools you'd actually use.",
      },
    ],
    articleLinks: [
      {
        href: "/articles/fintech-startup-ideas-csv",
        label: "Test five fintech ideas with fictional CSV files →",
      },
      {
        href: "/articles/prompt-regression-testing-support-emails",
        label: "Test a prompt change against ten support emails →",
      },
      {
        href: "/articles/design-csv-import-b2b",
        label: "Design a CSV import for your first B2B users →",
      },
    ],
    resources: [
      {
        title: "Indie Hackers",
        url: "https://indiehackers.com",
        description:
          "Community of developers building profitable products. Share progress, get feedback, and learn from others.",
      },
      {
        title: "Hacker News",
        url: "https://news.ycombinator.com",
        description:
          "Tech community for product discovery and feedback. Great for Show HN launches and getting early users.",
      },
    ],
  },
  designers: {
    slug: "designers",
    name: "Designers",
    title: "Startup Ideas for Designers",
    metaDescription:
      "Curated startup ideas perfect for designers. Filter by build time, revenue potential, and tech stack.",
    description:
      "Ideas that put your design skills front and center. Ship polished products, tools for creatives, and interfaces people pay for.",
    icon: Palette,
    skillChip: "Intermediate skill level",
    timeChip: "Flexible build time",
    positioning:
      "Designers win when UX is the product. These ideas let you ship polished interfaces fast, sell to creative professionals, or build tools other designers pay for daily.",
    advantages: traitsToAdvantages([
      "Strong visual and UX skills",
      "Understand user psychology",
      "Can create compelling landing pages",
    ]),
    resources: [
      {
        title: "Dribbble",
        url: "https://dribbble.com",
        description: "Design community for inspiration and exposure",
      },
      {
        title: "Designer Fund",
        url: "https://designerfund.com",
        description: "Resources for design founders",
      },
    ],
    articleLinks: [
      {
        href: "/articles/vibe-coding-design-sprint-weekend",
        label: "Run a weekend design sprint with a working prototype →",
      },
      {
        href: "/articles/vibe-coding-for-designers",
        label: "Vibe coding for designers: ship a real app in a weekend →",
      },
      {
        href: "/articles/claude-code-for-designers",
        label: "Claude Code for designers: from Figma frame to live app →",
      },
      {
        href: "/articles/figma-make-vs-lovable",
        label: "Figma Make vs Lovable: which should designers use? →",
      },
      {
        href: "/articles/why-ai-built-apps-look-the-same",
        label: "Why AI-built apps all look the same (and how to fix it) →",
      },
      {
        href: "/articles/vibe-coding-101",
        label: "Vibe Coding 101 →",
      },
      {
        href: "/articles/the-3-screen-mvp-framework",
        label: "The 3-screen MVP framework →",
      },
    ],
  },
  "non-technical": {
    slug: "non-technical",
    name: "Non-Technical Founders",
    title: "MVP Ideas for Non-Technical Founders (No Code)",
    h1: "Startup Ideas for Non-Technical Founders",
    metaDescription:
      "MVP ideas for non-technical founders, plus how to build one without code or a technical co-founder: AI builders, no-code tools, weekend-sized scope.",
    description:
      "Ideas you can build without coding. Use no-code tools, AI builders, or hire developers for specific components.",
    icon: Lightbulb,
    skillChip: "Beginner-friendly",
    timeChip: "8-12 hours with no-code",
    positioning:
      "Being non-technical isn't a weakness—it's a different kind of strength. You have deep domain expertise, strong customer empathy, and sales skills that many technical founders lack. With modern no-code tools and AI builders, you can now build functional products without writing a single line of code. Your advantage is understanding the business problem deeply while technical execution becomes a commodity.",
    advantages: [
      {
        icon: Target,
        title: "Business & Domain Expertise",
        description:
          "You understand the market, the pain points, and what customers actually need.",
      },
      {
        icon: MessageCircle,
        title: "Strong Communication Skills",
        description:
          "You can sell, pitch, and build relationships—skills that close deals.",
      },
      {
        icon: HeartHandshake,
        title: "Customer-First Thinking",
        description:
          "You validate through conversations, not code. That's often the faster path to product-market fit.",
      },
    ],
    resources: [
      {
        title: "MakerPad",
        url: "https://makerpad.zapier.com",
        description: "Learn to build with no-code tools",
      },
      {
        title: "No Code MBA",
        url: "https://nocode.mba",
        description: "No-code courses and tutorials for founders",
      },
    ],
    articleLinks: [
      {
        href: "/articles/best-ai-app-builder-non-technical-founders",
        label: "Best AI app builder for non-technical founders →",
      },
      {
        href: "/articles/mvp-agency-vs-freelancer-vs-ai-tools",
        label: "MVP agency vs freelancer vs AI tools: what to pick in 2026 →",
      },
      {
        href: "/articles/vibe-coding-vs-no-code",
        label: "Vibe coding vs no-code vs low-code: what's the difference? →",
      },
      {
        href: "/articles/no-code-mvp-guide-2026",
        label: "No-code MVP: how to build one in a weekend →",
      },
      {
        href: "/articles/mvp-for-non-technical-founders",
        label: "How to build an MVP as a non-technical founder →",
      },
    ],
    faqs: [
      {
        question: "How do I build an MVP without a technical co-founder?",
        answer:
          "Cut the idea until one screen solves it, talk to ten people who already have the problem, then build it with an AI builder like Lovable, Bolt.new, or Cursor. You don't need to learn to code or give away 30–50% equity first. Look for a technical partner later, if the product proves it needs one.",
        readMore: [
          {
            href: "/articles/mvp-for-non-technical-founders",
            label:
              "The full guide: How to Build an MVP as a Non-Technical Founder →",
          },
          {
            href: "/articles/no-code-mvp-guide-2026",
            label: "No-Code MVP weekend guide →",
          },
          {
            href: "/articles/do-you-need-a-technical-co-founder-2026",
            label: "Do You Need a Technical Co-Founder in 2026? →",
          },
        ],
      },
      {
        question:
          "Which platforms do non-technical founders use to ship an MVP quickly?",
        answer:
          "Most start in a browser builder: Lovable or Bolt.new turns a plain-English brief into a working app with no setup. When they need more control, they move the project into Cursor or Claude Code. Add Stripe for payments and Vercel for hosting, and a first stack can start for under $40 a month.",
        readMore: [
          {
            href: "/articles/best-ai-app-builder-non-technical-founders",
            label: "Best AI App Builder for Non-Technical Founders →",
          },
          {
            href: "/articles/non-technical-founder-stack-2026",
            label: "Non-Technical Founder Stack 2026 →",
          },
        ],
      },
      {
        question:
          "Should non-technical founders on a limited budget hire an MVP agency?",
        answer:
          "Usually not for version one. Agencies often quote $30k–$80k for something nobody has validated yet. A scoped first version built with AI tools costs roughly $40 a month in tooling plus a weekend of your time. Hire developers later for specific components, like payments or integrations, once real users prove the idea.",
        readMore: {
          href: "/articles/how-much-does-it-cost-to-build-an-mvp-2026",
          label: "How Much Does It Cost to Build an MVP in 2026? →",
        },
      },
    ],
  },
  "solo-founders": {
    slug: "solo-founders",
    name: "Solo Founders",
    title: "Startup Ideas for Solo Founders",
    metaDescription:
      "Curated startup ideas optimized for one person to build and run. Low operational complexity, scalable, and manageable without a team.",
    description:
      "Ideas optimized for one person to build and run. Low operational complexity, scalable, and manageable without a team.",
    icon: User,
    skillChip: "Mixed skill levels",
    timeChip: "8-12 hours build time",
    positioning:
      "Going solo isn't a limitation—it's a superpower. You can move faster than any team, make decisions without meetings, and pivot on a dime. The best solo founder businesses are ones that leverage automation, have low customer support needs, and can scale without adding headcount. These ideas are specifically chosen because one person can build, launch, and grow them to meaningful revenue.",
    advantages: [
      {
        icon: Rocket,
        title: "Move Fast, Decide Faster",
        description:
          "No consensus needed, no meetings. Ship in hours what teams ship in weeks.",
      },
      {
        icon: ShieldCheck,
        title: "Full Control, Full Ownership",
        description:
          "No investors, no co-founder conflicts. Build exactly what you want.",
      },
      {
        icon: TrendingUp,
        title: "Profit From Day One",
        description:
          "No salaries to pay, no burn rate to manage. Every dollar of revenue is yours.",
      },
    ],
    resources: [
      {
        title: "Indie Hackers",
        url: "https://indiehackers.com",
        description: "Community of solo founders building profitable products",
      },
      {
        title: "MicroConf",
        url: "https://microconf.com",
        description: "Community and events for bootstrapped founders",
      },
    ],
    articleLinks: [
      {
        href: "/articles/scope-paid-saas-pilot",
        label: "Scope a paid SaaS pilot →",
      },
      {
        href: "/articles/concierge-mvp-first-customer",
        label: "Run a concierge MVP with your first customer →",
      },
      {
        href: "/articles/programs-solo-founders-idea-to-mvp",
        label: "What programs help solo founders go from idea to MVP? →",
      },
      {
        href: "/articles/the-1k-month-idea",
        label: "The $1K/month idea →",
      },
      {
        href: "/articles/build-in-public-2026",
        label: "Build in public in 2026 →",
      },
      {
        href: "/articles/how-to-get-your-first-10-customers",
        label: "How to get your first 10 customers →",
      },
      {
        href: "/articles/how-to-price-your-weekend-mvp",
        label: "How to price your weekend MVP →",
      },
      {
        href: "/articles/stop-selling-ai-subscriptions-start-selling-ai-work",
        label: "Stop selling AI subscriptions — sell AI work →",
      },
    ],
  },
  "weekend-builders": {
    slug: "weekend-builders",
    name: "Weekend Builders",
    title: "Startup Ideas for Weekend Builders",
    metaDescription:
      "Curated startup ideas perfect for weekend builders. Filter by build time, revenue potential, and tech stack.",
    description:
      "Tight-scope ideas you can take from Friday night to Sunday launch. Built for momentum, not perfection.",
    icon: Calendar,
    skillChip: "Mixed skill level",
    timeChip: "8-10 hours build time",
    positioning:
      "Weekend builders trade perfection for momentum. These ideas have tight scope, obvious value props, and a realistic path from Friday night to Sunday launch.",
    advantages: traitsToAdvantages([
      "Limited time availability",
      "Value shipping over perfection",
      "Comfortable with MVPs",
    ]),
    resources: [
      {
        title: "Ship 30 for 30",
        url: "https://marclou.beehiiv.com",
        description: "Build and launch fast, repeatedly",
      },
      {
        title: "Weekend MVP",
        url: SITE,
        description: "Templates and prompts to ship by Sunday",
      },
    ],
    articleLinks: [
      {
        href: "/articles/scale-weekend-app-traffic-spike",
        label: "Rehearse a burst of signups before launch →",
      },
      {
        href: "/articles/ship-it-saturday-framework",
        label: "Ship It Saturday framework →",
      },
      {
        href: "/articles/collect-user-feedback-on-your-mvp",
        label: "How to collect user feedback on your MVP →",
      },
      {
        href: "/articles/stop-overthinking-start-building",
        label: "Stop overthinking, start building →",
      },
      {
        href: "/articles/how-to-price-your-weekend-mvp",
        label: "How to price your weekend MVP →",
      },
      {
        href: "/articles/the-real-cost-of-not-shipping",
        label: "The real cost of not shipping →",
      },
    ],
  },
  "side-hustlers": {
    slug: "side-hustlers",
    name: "Side Hustlers",
    title: "Startup Ideas for Side Hustlers",
    metaDescription:
      "Curated startup ideas perfect for side hustlers. Filter by build time, revenue potential, and tech stack.",
    description:
      "Low-maintenance ideas that earn while you keep your day job. Automation-first products with clear ROI for busy buyers.",
    icon: Briefcase,
    skillChip: "Mixed skill level",
    timeChip: "Flexible build time",
    positioning:
      "Side hustlers need low-maintenance products that earn while you keep your day job. These ideas prioritize automation, async delivery, and clear ROI for busy buyers.",
    advantages: traitsToAdvantages([
      "Time-constrained but consistent",
      "Looking for supplemental income",
      "Risk-averse, keeping job security",
    ]),
    resources: [
      {
        title: "Side Project Stack",
        url: "https://sideprojectstack.com",
        description: "Tool stacks for shipping side projects",
      },
      {
        title: "r/SideProject",
        url: "https://www.reddit.com/r/SideProject/",
        description: "Community for launching and sharing side projects",
      },
    ],
  },
  marketers: {
    slug: "marketers",
    name: "Marketers",
    title: "Startup Ideas for Marketers",
    metaDescription:
      "Curated startup ideas for marketers and growth teams. Build content tools, campaign automation, and conversion products you can ship in a weekend.",
    description:
      "Ideas built for growth marketers, performance teams, and content operators. Ship tools that automate campaigns, repurpose content, and improve conversion.",
    icon: Megaphone,
    skillChip: "Mixed skill level",
    timeChip: "8-12 hours build time",
    positioning:
      "Marketers have a unique edge: you know what channels convert, what copy resonates, and what workflows teams actually pay for. While engineers build features, you build distribution. These ideas let you productize that knowledge—content automation, landing page tools, ad workflows, and conversion products that solve problems you've lived firsthand.",
    advantages: [
      {
        icon: Target,
        title: "Channel & Funnel Expertise",
        description:
          "You know which metrics matter and where buyers drop off. Build tools that fix real funnel leaks.",
      },
      {
        icon: TrendingUp,
        title: "Built-In Distribution",
        description:
          "Your network, newsletter, and audience are launch channels. Ship to people who already trust you.",
      },
      {
        icon: Zap,
        title: "Fast Validation Loops",
        description:
          "Test with ad spend, landing pages, or content experiments before writing a line of code.",
      },
    ],
    articleLinks: [
      {
        href: "/articles/ecommerce-landing-page-maker-variants",
        label: "Compare three WooCommerce pages from grind selection to checkout →",
      },
    ],
    resources: [
      {
        title: "Marketing Examples",
        url: "https://marketingexamples.com",
        description: "Real marketing tactics and case studies to inspire your build",
      },
      {
        title: "r/marketing",
        url: "https://www.reddit.com/r/marketing/",
        description: "Community of marketing professionals sharing tactics and tools",
      },
    ],
  },
  freelancers: {
    slug: "freelancers",
    name: "Freelancers",
    title: "Startup Ideas for Freelancers",
    metaDescription:
      "Startup ideas for freelancers and SaaS ideas for freelancers: AI weekend MVPs that productize client pain, admin work, and niche expertise.",
    description:
      "AI-assisted MVP ideas freelancers can ship between client work: productized tools for outreach, proposals, reporting, and niche service workflows.",
    icon: HeartHandshake,
    skillChip: "Mixed skill level",
    timeChip: "8-12 hours build time",
    positioning:
      "Freelancers see expensive workflow gaps before software teams do because clients explain them in every kickoff, revision, and invoice cycle. You already know which manual tasks buyers tolerate, which outcomes they pay for, and what language makes the pain obvious. Weekend MVPs let you turn repeated service work into focused SaaS ideas for freelancers without abandoning your client pipeline.",
    advantages: [
      {
        icon: HeartHandshake,
        title: "Client Pain on Repeat",
        description:
          "You hear the same bottlenecks across accounts, making it easier to spot problems worth productizing.",
      },
      {
        icon: Target,
        title: "Niche Buyer Insight",
        description:
          "Your specialty gives you precise ICPs, sharper positioning, and real examples for landing page copy.",
      },
      {
        icon: Zap,
        title: "Service-to-SaaS Path",
        description:
          "Automate one repeatable deliverable first, then sell it as a lightweight product to similar clients.",
      },
    ],
    articleLinks: [
      {
        href: "/articles/vibe-coding-mvp-freelance-scope-creep",
        label: "Build a tool that spots freelance scope creep →",
      },
    ],
    resources: [
      {
        title: "Freelancers Union",
        url: "https://www.freelancersunion.org",
        description:
          "Practical resources for independent workers, contracts, benefits, and freelance business operations.",
      },
      {
        title: "Millo",
        url: "https://millo.co",
        description:
          "Advice on pricing, client acquisition, and turning freelance skills into stronger businesses.",
      },
    ],
  },
  creators: {
    slug: "creators",
    name: "Creators",
    title: "Startup Ideas for Creators",
    metaDescription:
      "Startup ideas for creators and creator tool ideas: AI weekend MVPs for content repurposing, audience growth, and monetization workflows.",
    description:
      "Creator tool ideas you can build in a weekend: repurposing systems, audience analytics, sponsorship workflows, and products that turn content into revenue.",
    icon: Video,
    skillChip: "Mixed skill level",
    timeChip: "8-12 hours build time",
    positioning:
      "Creators have an unfair advantage because you feel the content treadmill, platform shifts, and monetization pressure firsthand. You can test a tool with your own workflow, explain the value in public, and recruit early users from adjacent creators. AI-assisted weekend MVPs are especially strong here because the best creator products save time or unlock one more revenue stream immediately.",
    advantages: [
      {
        icon: Video,
        title: "Workflow as Test Lab",
        description:
          "Your own publishing process reveals painful tasks you can automate and validate before selling.",
      },
      {
        icon: Sparkles,
        title: "Audience-Led Launches",
        description:
          "Your content, newsletter, or social channels can generate feedback before the product is polished.",
      },
      {
        icon: TrendingUp,
        title: "Monetization Instinct",
        description:
          "You know which tools help creators earn more, repurpose faster, or package expertise into products.",
      },
    ],
    resources: [
      {
        title: "Creator Science",
        url: "https://creatorscience.com",
        description:
          "Interviews and playbooks on creator businesses, audience growth, and sustainable monetization.",
      },
      {
        title: "The Tilt",
        url: "https://www.thetilt.com",
        description:
          "Creator economy research and practical guidance for building content-led businesses.",
      },
    ],
  },
  "small-business-owners": {
    slug: "small-business-owners",
    name: "Small Business Owners",
    title: "Startup Ideas for Small Business Owners",
    metaDescription:
      "Startup ideas for small business owners and SMB SaaS ideas: AI weekend MVPs for local ops, lead follow-up, reviews, and admin automation.",
    description:
      "Weekend MVP ideas for small business owners who know local workflows firsthand. Build simple SaaS that saves time, captures leads, or automates repeat admin.",
    icon: Store,
    skillChip: "Mixed skill level",
    timeChip: "8-12 hours build time",
    positioning:
      "Small business owners have unfair insight into the messy, high-value work hidden behind the counter: missed calls, late invoices, reviews, scheduling, and follow-up. You understand buyer urgency because you are the buyer, and you can test tools against real daily operations immediately. The best SMB SaaS ideas start narrow, save obvious time, and prove ROI without a long sales cycle.",
    advantages: [
      {
        icon: Store,
        title: "Operational Reality",
        description:
          "You know which tasks break during busy days and which automation would actually get used.",
      },
      {
        icon: HeartHandshake,
        title: "Local Trust Network",
        description:
          "Nearby owners, vendors, and operators can become early testers because they share similar pain.",
      },
      {
        icon: ShieldCheck,
        title: "ROI-First Judgment",
        description:
          "You can quickly reject nice-to-have ideas and focus on tools that save time or recover revenue.",
      },
    ],
    articleLinks: [
      {
        href: "/articles/low-code-mvp-warranty-lookup",
        label: "Build a warranty lookup for repair calls →",
      },
      {
        href: "/articles/saas-startup-ideas-small-business-spreadsheets",
        label: "Find five SaaS ideas in everyday spreadsheets →",
      },
    ],
    resources: [
      {
        title: "SCORE",
        url: "https://www.score.org",
        description:
          "Free mentoring, templates, and workshops for small business planning and operations.",
      },
      {
        title: "U.S. Small Business Administration",
        url: "https://www.sba.gov",
        description:
          "Official small business guidance on funding, operations, local assistance, and growth.",
      },
    ],
  },
};

export const AUDIENCE_SLUGS = Object.keys(AUDIENCE_PAGES);

/** Every audience hub, in tab order. */
const AUDIENCE_TILES: Array<{
  slug: string;
  label: string;
  icon: LucideIcon;
}> = [
  { slug: "developers", label: "Developers", icon: Terminal },
  { slug: "designers", label: "Designers", icon: Palette },
  { slug: "non-technical", label: "Non-Technical", icon: Lightbulb },
  { slug: "solo-founders", label: "Solo Founders", icon: User },
  { slug: "weekend-builders", label: "Weekend Builders", icon: Calendar },
  { slug: "side-hustlers", label: "Side Hustlers", icon: Briefcase },
  { slug: "marketers", label: "Marketers", icon: Megaphone },
  { slug: "freelancers", label: "Freelancers", icon: HeartHandshake },
  { slug: "creators", label: "Creators", icon: Video },
  { slug: "small-business-owners", label: "Small Business Owners", icon: Store },
];

/* ------------------------------------------------------------------ */
/* Params + metadata                                                   */
/* ------------------------------------------------------------------ */

export async function generateStaticParams() {
  // Hardcoded — these are stable SEO URLs; Convex may be down at build time.
  return AUDIENCE_SLUGS.map((audience) => ({ audience }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ audience: string }>;
}): Promise<Metadata> {
  const { audience } = await params;
  const page = AUDIENCE_PAGES[audience];
  if (!page) return {};
  const url = `${SITE}/ideas-for/${page.slug}`;
  return {
    title: { absolute: `${page.title} | Weekend MVP` },
    description: page.metaDescription,
    authors: [{ name: "John Iseghohi" }],
    alternates: { canonical: `/ideas-for/${page.slug}` },
    openGraph: {
      type: "website",
      url,
      title: `${page.title} | Weekend MVP`,
      description: page.metaDescription,
      images: [
        {
          url: OG_IMAGE,
          alt: "Weekend MVP — ship your product in 48 hours",
          type: "image/png",
          width: 1200,
          height: 630,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${page.title} | Weekend MVP`,
      description: page.metaDescription,
      images: [OG_IMAGE],
    },
  };
}

/* ------------------------------------------------------------------ */
/* JSON-LD — ported from the legacy audience pages                     */
/* ------------------------------------------------------------------ */

function buildSchema(
  page: AudiencePage,
  description: string,
  ideas: Awaited<ReturnType<typeof fetchIdeasByAudience>>,
) {
  const url = `${SITE}/ideas-for/${page.slug}`;
  return buildGraph(
    personSchema(),
    organizationSchema(),
    websiteSchema(),
    {
      ...collectionPageSchema({
        title: page.title,
        description,
        url,
        audienceType: page.name,
      }),
      mainEntity: ideasItemList(ideas),
    },
    breadcrumbSchema([
      { label: "Home", href: "/" },
      { label: "Startup Ideas", href: "/startup-ideas" },
      { label: page.name, href: url },
    ]),
    page.faqs?.length
      ? faqPageSchema(page.faqs, { id: `${url}#faq` })
      : null,
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default async function AudienceHubPage({
  params,
}: {
  params: Promise<{ audience: string }>;
}) {
  const { audience } = await params;
  if (!AUDIENCE_PAGES[audience]) notFound();
  await connection();
  return <CachedAudienceHub slug={audience} />;
}

/** Italic tail appended to the H1 (WP56 ruling: the existing title stays verbatim first). */
const AUDIENCE_TAIL: Record<string, string> = {
  developers: "with an unfair advantage.",
  designers: "built around your craft.",
  "non-technical": "you can build with no-code.",
  "solo-founders": "built to run alone.",
  "weekend-builders": "to ship by Sunday.",
  "side-hustlers": "to build around your day job.",
  marketers: "that start with your audience.",
  freelancers: "from the work you already do.",
  creators: "built around your audience.",
  "small-business-owners": "that fit how you run things.",
};

async function CachedAudienceHub({ slug }: { slug: string }) {
  "use cache";
  cacheTag("ideas", "ref-tables", `audience:${slug}`);
  // Tag revalidation on upsert keeps hubs fresh; hourly TTL was pure I/O.
  cacheLife("days");
  const page = AUDIENCE_PAGES[slug];
  const [ideas, audienceRow] = await Promise.all([
    fetchIdeasByAudience(slug),
    fetchAudienceReference(slug),
  ]);

  // Reference-table copy drives the hero when Convex is reachable; the
  // static port (same manifest data) is the build-time fallback.
  const description = audienceRow?.description ?? page.description;
  const resources: Resource[] =
    (audienceRow?.resources as Resource[] | undefined)?.filter(
      (r) => r?.title && r?.url,
    ) ?? page.resources;

  const schema = buildSchema(page, description, ideas);
  const list = toPublicIdeas(ideas);
  const tail = AUDIENCE_TAIL[slug];
  const others = AUDIENCE_TILES.filter((tile) => tile.slug !== slug);

  return (
    <PublicShell>
      <JsonLd schema={schema} />
      <HubTracker
        event="view_audience_page"
        props={{ audience_name: page.name, idea_count: ideas.length }}
      />

      <PageHeader
        crumbs={[
          { label: "Home", href: "/" },
          { label: `Ideas for ${page.name}` },
        ]}
        title={
          <>
            {page.h1 ?? page.title}
            {tail && (
              <>
                {" "}
                <Em>{tail}</Em>
              </>
            )}
          </>
        }
        description={description}
        meta={[
          ideas.length > 0 ? (
            <>
              <span className="font-medium text-home-ink">{ideas.length}</span> curated ideas
            </>
          ) : null,
          page.skillChip,
          page.timeChip,
        ]}
      />

      {slug === "non-technical" ? (
        <Container className="pt-6">
          <Link href={workshopHref("ideas-non-technical", "builder-choice", "builder-choice")} className="font-medium text-home-orange-ink underline underline-offset-4">
            Join the free clinic and choose an AI app builder
          </Link>
        </Container>
      ) : null}

      <LinkTabs
        className="pt-10"
        groups={[
          {
            ariaLabel: "Ideas for",
            links: AUDIENCE_TILES.map((tile) => ({
              href: `/ideas-for/${tile.slug}`,
              label: tile.label,
              current: tile.slug === slug,
            })),
          },
        ]}
      />

      {/* Why This Audience */}
      <InkBand inset labelledBy="why-heading">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[6fr_5fr] lg:gap-16">
          <SectionHeading id="why-heading" dark intro={page.positioning} className="gap-5">
            Why {page.name} Are <Em dark>Uniquely Positioned</Em>
          </SectionHeading>
          <ol className="flex flex-col self-start border-b border-home-dr">
            {page.advantages.map((advantage, index) => (
              <li key={advantage.title} className="flex gap-4 border-t border-home-dr py-5">
                <span aria-hidden className="font-editorial text-[22px] italic leading-[1.2] text-home-orange-light">
                  {index + 1}
                </span>
                <div className="flex flex-col gap-1.5">
                  <h3 className="font-editorial text-[22px] font-normal leading-[1.2] text-home-d1 md:text-2xl">
                    {advantage.title}
                  </h3>
                  <p className="text-[15px] leading-[1.55] text-home-d2">{advantage.description}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </InkBand>

      {page.faqs?.length ? (
        <HubFaq items={page.faqs} variant="questions" labelledBy="why-heading" />
      ) : null}

      {page.articleLinks?.length ? (
        <Container className="pt-10">
          {page.articleLinks.map((link) => (
            <p key={link.href} className="max-w-3xl text-[17px] leading-[1.6] text-home-ink-2">
              <Link
                href={link.href}
                className="font-medium text-home-orange-ink underline underline-offset-4 transition-colors hover:text-home-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-home-orange-ink motion-reduce:transition-none"
              >
                {link.label}
              </Link>
            </p>
          ))}
        </Container>
      ) : null}

      {/* Ideas */}
      {list.length > 0 ? (
        <Container className="py-14 lg:py-20">
          <IdeaBrowser
            ideas={list}
            headingId="ideas-heading"
            heading={
              <>
                Curated Ideas for <Em>{page.name}</Em>
              </>
            }
          />
        </Container>
      ) : null}

      {/* Resources */}
      {resources.length > 0 || slug === "solo-founders" ? (
        <section aria-labelledby="resources-heading" className="py-14 lg:py-20">
          <Container className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2 lg:gap-14">
            <h2
              id="resources-heading"
              className="font-editorial text-[32px] font-normal leading-[1.05] tracking-[-0.02em] text-balance text-home-ink md:text-[40px]"
            >
              Resources for <Em>{page.name}</Em>
            </h2>
            <ul className="border-t border-home-ink">
              {slug === "solo-founders" && (
                <li className="border-b border-home-rule py-5 leading-relaxed text-home-ink-2">
                  Building around a day job? Weekend MVP’s five daily emails help you pick and test one idea.
                  John’s free Saturday workshop turns that idea into a weekend plan.
                  <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 font-medium text-home-orange-ink">
                    <Link className="underline underline-offset-4" href={starterHref("ideas-solo-founders", "solo-ideas-program")}>Get the free 5-to-9 Starter</Link>
                    <Link className="underline underline-offset-4" href={workshopHref("ideas-solo-founders", "solo-ideas-workshop", "idea-to-mvp")}>See the next Idea to MVP workshop</Link>
                  </div>
                </li>
              )}
              {resources.map((resource) => (
                <li key={resource.url} className="border-b border-home-rule">
                  <NavExternalLink
                    href={resource.url}
                    className="group flex flex-col gap-1.5 py-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-home-orange-ink"
                  >
                    <span className="flex items-center gap-2 font-editorial text-[22px] leading-[1.2] text-home-ink md:text-2xl">
                      {resource.title}
                      <ArrowUpRight
                        size={18}
                        strokeWidth={1.75}
                        aria-hidden="true"
                        className="shrink-0 text-home-orange-ink transition-transform duration-200 ease-[cubic-bezier(0.25,1,0.5,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none"
                      />
                    </span>
                    <span className="text-[15px] leading-[1.55] text-home-ink-2">{resource.description}</span>
                  </NavExternalLink>
                </li>
              ))}
            </ul>
          </Container>
        </section>
      ) : null}

      {/* Other Audiences */}
      <KeepBrowsing
        id="other-audiences-heading"
        heading="Ideas For Other Audiences"
        links={[
          ...others.map((tile) => ({ href: `/ideas-for/${tile.slug}`, label: tile.label })),
          { href: "/startup-ideas", label: "All Ideas" },
        ]}
      />

      <HubCta
        heading="Ready to start building?"
        body={`Get the Weekend MVP Starter Kit with templates optimized for ${page.name.toLowerCase()}.`}
      />
    </PublicShell>
  );
}
