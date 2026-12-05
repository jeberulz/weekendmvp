import type { ReactNode } from "react";
import Link from "next/link";

import { Seal } from "@/components/Seal";
import { BeehiivSubscribeForm } from "@/components/forms/BeehiivSubscribeForm";
import { Container, Em, Eyebrow } from "@/components/home/ui";
import { GROK_BOT_MASTERCLASS_WAITLIST_TAG } from "@/lib/beehiiv-client";
import { cn } from "@/lib/utils";

import styles from "./waitlist.module.css";

const LABEL = "font-mono text-[11px] font-medium uppercase leading-[1.3] tracking-[0.08em]";
const HEADING = "text-balance font-editorial text-[clamp(34px,4.4vw,54px)] font-normal leading-[1.05] tracking-[-0.02em]";
const SPLIT = "grid gap-[clamp(28px,4vw,48px)] min-[960px]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] min-[960px]:gap-16";
const STICKY = "min-[960px]:sticky min-[960px]:top-28 min-[960px]:self-start";
const BODY = "max-w-[62ch] leading-[1.6] text-home-ink-3";
const LINK = "font-medium text-home-orange-ink underline decoration-1 underline-offset-4 transition-colors duration-180 hover:text-home-ink";

const MODULES = [
  {
    title: "The Interview",
    text: "The Chief of Staff learns you, one question at a time. Better context means better AI — that is genuinely the whole secret.",
  },
  {
    title: "The Starter Team",
    text: "3 bots, 3 prompts, one afternoon. The inbox bot, the money bot, the marketing bot — each with one small first task.",
  },
  {
    title: "The Money Bot",
    text: "Never miss a bill. Stop paying for things you don't use. The subscription audit, with real numbers.",
  },
  {
    title: "Plan My Week",
    text: "The daily system. One bot to talk to, and it pulls from your calendar and your inbox to lay out Monday to Friday.",
  },
  {
    title: "Departments",
    text: "Folders as departments — the Level 3 setup, grown from 3 bots. Five bots, thirteen folders, each one a team that runs while you do something else.",
  },
  {
    title: "Training Your Bots",
    text: "Pick the drafts you like and say why. Pick the ones you don't like and say why. That's the whole training method.",
  },
] as const;

const FAQ = [
  {
    question: "What is the masterclass?",
    answer:
      "The full Grok Bot system I run in my 5-to-9 — the interview, the starter team, the money bot, the weekly plan, departments, and how to train your bots. It builds on the free video series, and it teaches the setup I actually use, not a demo.",
  },
  {
    question: "When does it open?",
    answer:
      "There's no date yet. The waitlist is how I decide whether to build it — if enough people join, it gets built, and waitlisters get first access.",
  },
  {
    question: "How much will it cost?",
    answer:
      "Price isn't set yet, and joining the waitlist costs nothing. When the price is set, the waitlist hears it first.",
  },
] as const;

function WaitlistForm({ placement }: { placement: "hero" | "final" }) {
  return (
    <div className="grid w-full max-w-[520px] gap-2 text-left">
      <BeehiivSubscribeForm
        noAutomation
        tags={[GROK_BOT_MASTERCLASS_WAITLIST_TAG]}
        utmCampaign="grok-bot-masterclass"
        utmSource={`grok-bot-masterclass-${placement}`}
        successHref="/grok-bot-masterclass?joined=true"
        successMessage="You're on the list — first access when it opens."
        showFirstName={false}
        inlineEmail
        emailPlaceholder="you@work.com"
        submitLabel="Join the waitlist"
        disableEmbedFallback
        emailLabelClassName="text-[13px] font-medium"
        inputClassName="h-12 min-w-0 border-home-rule bg-home-card py-0 text-base text-home-ink placeholder:text-home-ink-3 transition duration-180 hover:border-home-ink-3 focus:border-home-orange-ink focus:ring-[3px] focus:ring-home-orange-ink/22"
        buttonClassName="min-h-12 cursor-pointer whitespace-nowrap bg-home-orange-ink px-6 py-0 text-[15px] text-white duration-180 hover:bg-[#8f3f00] focus:ring-0 focus:ring-home-orange-ink disabled:cursor-wait"
      />
      <p className="text-[13px] leading-[1.6] text-home-ink-3">
        One email when the masterclass opens. Nothing else until then. Unsubscribe anytime.
      </p>
    </div>
  );
}

function SectionHeading({
  eyebrow,
  title,
  id,
  children,
  className,
}: {
  eyebrow: string;
  title: ReactNode;
  id: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("grid content-start gap-3.5", className)}>
      <Eyebrow className={LABEL}>{eyebrow}</Eyebrow>
      <h2 id={id} className={HEADING}>{title}</h2>
      {children}
    </header>
  );
}

export function WaitlistHero() {
  return (
    <section
      aria-labelledby="waitlist-hero-title"
      className={cn(styles.section, styles.hero, styles.dots, "home-dots overflow-x-clip border-b border-home-rule")}
    >
      <Container className={cn(styles.wrap, "grid items-center gap-[clamp(40px,6vw,64px)] min-[960px]:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]")}>
        <div className="grid justify-items-start gap-6">
          <Eyebrow className={LABEL}>Grok Bot Masterclass — waitlist</Eyebrow>
          <h1
            id="waitlist-hero-title"
            className="text-balance font-editorial text-[clamp(44px,6.2vw,76px)] font-normal leading-[1.02] tracking-[-0.025em]"
          >
            Run your 5-to-9 with an AI team. <Em>The full system, every bot, every prompt.</Em>
          </h1>
          <p className="max-w-[38ch] text-[clamp(17px,1.6vw,20px)] leading-[1.55] text-home-ink-3">
            I&rsquo;m turning the Grok Bot series into a full masterclass — the setup I actually run, every bot, every prompt, the whole system. Join the waitlist and you&rsquo;ll get first access when it opens.
          </p>
          <WaitlistForm placement="hero" />
          <p className="max-w-[520px] border-t border-home-rule pt-[18px] text-sm leading-[1.6] text-home-ink-3">
            The free Grok Bot series walks through the starter team first — the masterclass is the whole system, from 3 bots to departments.
          </p>
        </div>
        <figure className="relative grid w-full max-w-[520px] justify-items-center justify-self-center min-[960px]:justify-self-end">
          <Seal
            ringText="GROK BOT MASTERCLASS · JOIN THE WAITLIST · "
            core="5–9"
            className="pointer-events-none size-[220px] opacity-90 mix-blend-multiply min-[560px]:size-[300px] [&_textPath]:tracking-[0.06em]"
          />
          <figcaption className="mt-6 max-w-[320px] text-center text-sm leading-[1.6] text-home-ink-3">
            <span className={cn(LABEL, "mr-2 text-home-orange-ink")}>The promise</span>
            Not &ldquo;build your first app&rdquo; — run your life and business with an AI team.
          </figcaption>
        </figure>
      </Container>
    </section>
  );
}

export function WaitlistModules() {
  return (
    <section aria-labelledby="waitlist-modules-title" className={styles.section}>
      <Container className={cn(styles.wrap, SPLIT)}>
        <SectionHeading
          eyebrow="What's inside"
          id="waitlist-modules-title"
          title={<>Six modules. <Em>The whole system.</Em></>}
          className={STICKY}
        >
          <p className={BODY}>
            Each module is one part of the setup, taught the way I actually run it — with the prompts, word for word.
          </p>
        </SectionHeading>
        <div>
          <ol role="list" className={cn(styles.card, "px-5 py-1 min-[560px]:px-7 min-[560px]:py-2")}>
            {MODULES.map(({ title, text }, index) => (
              <li
                key={title}
                className="grid gap-2 border-t border-home-rule py-6 first:border-t-0 min-[560px]:grid-cols-[64px_minmax(0,1fr)] min-[560px]:gap-5"
              >
                <span className={cn(LABEL, "text-home-orange-ink min-[560px]:pt-[7px]")}>0{index + 1}</span>
                <div>
                  <h3 className="mb-1.5 font-editorial text-[clamp(22px,2.2vw,26px)] leading-[1.15] tracking-[-0.01em]">{title}</h3>
                  <p className={BODY}>{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Container>
    </section>
  );
}

export function WaitlistWhatYouGet() {
  const items = [
    {
      title: "First access",
      text: "Waitlisters get in before the masterclass opens to everyone else.",
    },
    {
      title: "The price first",
      text: "No price is set yet. When it is, the waitlist hears it first — joining costs nothing.",
    },
    {
      title: "The free series",
      text: "The Grok Bot video series walks through the starter team while the masterclass is built.",
    },
  ];
  return (
    <section aria-labelledby="waitlist-what-you-get-title" className={cn(styles.section, "border-y border-home-rule bg-[#FCFAF7]")}>
      <Container className={styles.wrap}>
        <SectionHeading
          eyebrow="What waitlisters get"
          id="waitlist-what-you-get-title"
          title={<>Join the list. <Em>Hear it first.</Em></>}
          className="mb-[clamp(28px,4vw,44px)]"
        />
        <div className="grid gap-4 md:grid-cols-3 md:gap-6">
          {items.map(({ title, text }) => (
            <div key={title} className={cn(styles.card, "grid content-start gap-3 p-7")}>
              <h3 className={cn(LABEL, "text-home-orange-ink")}>{title}</h3>
              <p className="leading-[1.55] text-home-ink-3">{text}</p>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}

export function WaitlistFaq() {
  return (
    <section aria-labelledby="waitlist-faq-title" className={cn(styles.section, "border-b border-home-rule")}>
      <Container className={cn(styles.wrap, SPLIT)}>
        <SectionHeading
          eyebrow="Questions"
          id="waitlist-faq-title"
          title={<>Asked, <Em>answered honestly.</Em></>}
          className={STICKY}
        />
        <div>
          {FAQ.map((item, index) => (
            <details key={item.question} open={index === 0} className="group border-t border-home-rule last:border-b">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-[22px] font-editorial text-[clamp(20px,2vw,24px)] leading-[1.2] transition-colors duration-180 hover:text-home-orange-ink [&::-webkit-details-marker]:hidden">
                {item.question}
                <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full border border-home-rule font-mono text-base leading-none text-home-orange-ink transition-colors duration-180 group-hover:border-home-orange-ink">
                  <span className="group-open:hidden">+</span>
                  <span className="hidden group-open:inline">–</span>
                </span>
              </summary>
              <p className={cn(BODY, "pr-12 pb-6")}>{item.answer}</p>
            </details>
          ))}
        </div>
      </Container>
    </section>
  );
}

export function WaitlistFinalCapture() {
  return (
    <section aria-labelledby="waitlist-final-title" className={cn(styles.section, styles.tight)}>
      <Container className={styles.wrap}>
        <div className={cn(styles.card, styles.dots, "home-dots grid justify-items-center gap-[18px] px-[clamp(24px,5vw,64px)] py-[clamp(40px,6vw,72px)] text-center")}>
          <Eyebrow className={LABEL}>Grok Bot Masterclass — waitlist</Eyebrow>
          <h2 id="waitlist-final-title" className={HEADING}>Join the waitlist.</h2>
          <p className={cn(BODY, "mb-2 text-lg")}>
            One email when the masterclass opens. Nothing else until then.
          </p>
          <WaitlistForm placement="final" />
          <p className="text-sm leading-[1.6] text-home-ink-3">
            Building in the 5-to-9? Start with the{" "}
            <Link href="/5-to-9-starter" className={LINK}>5-to-9 Starter</Link> while you wait.
          </p>
        </div>
      </Container>
    </section>
  );
}
