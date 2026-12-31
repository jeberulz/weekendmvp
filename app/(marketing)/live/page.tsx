import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Fragment } from "react";

import { DateTile } from "@/components/live/DateTile";
import { HostBlock } from "@/components/live/HostBlock";
import { LiveButton } from "@/components/live/LiveButton";
import { LiveFaq } from "@/components/live/LiveFaq";
import { LocalTime } from "@/components/live/LocalTime";
import { LumaRegisterLink } from "@/components/live/LumaRegisterLink";
import { PersistLiveAttrib } from "@/components/live/PersistLiveAttrib";
import { live } from "@/components/live/tokens";
import { newsreaderEditorial } from "@/lib/fonts";
import { liveHubText } from "@/lib/landing/live-hub-schedule";
import { readLiveHub, type LiveHubSection } from "@/lib/landing/read-live-hub";
import {
  BUILD_ALONG,
  FREE_WEBINAR,
  STARTUP_IDEAS_HREF,
} from "@/lib/live/config";
import { hubScheduleAt, type PastBuild } from "@/lib/live/hub";
import { readLiveClockMs } from "@/lib/live/now";
import { seatsFromSold } from "@/lib/live/seats";
import { loadSeatsInfo } from "@/lib/live/seats-server";
import { LIVE_SERIES_SUBSCRIBE_HREF } from "@/lib/live/sessions";
import { SITE } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { ScreenSketch } from "./48-hours/hydrotrail-sketches";
import {
  FREE_HUB_HREF,
  LIVE_HUB_PATH,
  STARTER_KIT_HREF,
  eventTime,
  hostBody,
  hubFaqItems,
  sessionCard,
  sessionDate,
  type HubAction,
  type SessionCardData,
} from "./live-hub-data";

export const instant = false;

async function getLiveHub() {
  "use cache";
  return readLiveHub();
}

export async function generateMetadata(): Promise<Metadata> {
  const copy = await getLiveHub();
  const title = liveHubText(copy.seoTitle);
  const description = liveHubText(copy.seoDescription);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: LIVE_HUB_PATH },
    openGraph: {
      type: "website",
      siteName: "Weekend MVP",
      locale: "en_GB",
      url: LIVE_HUB_PATH,
      title,
      description,
      images: [
        {
          url: `${SITE}/image/og-image.png`,
          alt: "Weekend MVP Live",
          type: "image/png",
          width: 1200,
          height: 630,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      site: "@weekendmvp",
      title,
      description,
      images: [
        {
          url: `${SITE}/image/og-image.png`,
          alt: "Weekend MVP Live",
        },
      ],
    },
  };
}

const newsletter = {
  href: LIVE_SERIES_SUBSCRIBE_HREF,
  label: "Join the newsletter",
};
const textLink =
  "rounded-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-home-orange-ink";

function Action({ action }: { action: HubAction }) {
  if (action.luma)
    return (
      <LumaRegisterLink href={action.href}>{action.label}</LumaRegisterLink>
    );
  return (
    <LiveButton
      href={action.href}
      external={action.external}
      className="h-auto min-h-[52px] py-2 text-center whitespace-normal"
    >
      {action.label}
    </LiveButton>
  );
}

function HubActions({ action }: { action?: HubAction }) {
  return (
    <div className="mt-3">
      {!action && (
        <p className="mb-3 text-sm text-home-ink-3">
          Free newsletter · Two emails a day
        </p>
      )}
      <div className="flex flex-col items-center gap-1 sm:flex-row sm:gap-6">
        <Action action={action ?? newsletter} />
        <Link
          href={STARTER_KIT_HREF}
          className={cn(textLink, "inline-flex min-h-10 items-center text-sm")}
        >
          Open the free Starter Kit
        </Link>
      </div>
    </div>
  );
}

function SessionCard({ card }: { card: SessionCardData }) {
  const { event, action } = card;
  const date = new Date(event.startAt);
  const part = (field: "weekday" | "month") =>
    date.toLocaleDateString("en-GB", { [field]: "short", timeZone: "UTC" });
  return (
    <article className="grid grid-cols-[56px_minmax(0,1fr)] items-start gap-4 rounded-2xl border border-home-rule bg-home-card p-5 sm:grid-cols-[68px_minmax(0,1fr)] sm:gap-6 sm:p-7 lg:grid-cols-[68px_minmax(0,1fr)_260px]">
      <DateTile
        month={part("month")}
        day={String(date.getUTCDate())}
        weekday={part("weekday")}
      />
      <div>
        <p className={cn(live.mono, "text-home-orange-ink")}>
          {event.kind === "webinar"
            ? "Free webinar · YouTube"
            : "Paid workshop · Zoom"}
        </p>
        <h3 className="font-editorial mt-2 text-2xl leading-tight font-medium sm:text-3xl">
          {card.title}
        </h3>
        <p className="mt-2 font-semibold">{eventTime(event)}</p>
        <LocalTime startMs={event.startAt} endMs={event.endAt} />
        <p className="mt-3 text-[15px] leading-relaxed text-home-ink-2">
          {card.detail}
        </p>
      </div>
      <div className="col-span-full flex flex-col items-center gap-3 border-t border-home-rule pt-4 max-lg:[&>a]:w-full lg:col-span-1 lg:border-0 lg:pt-0">
        <p className="text-center text-sm font-semibold text-home-sage-ink">
          {card.status}
        </p>
        {action && <Action action={action} />}
      </div>
    </article>
  );
}

function BuildExample({ build }: { build: PastBuild }) {
  const { session, startAt, registrantsOnly, replay } = build;
  const hydro = session.id === FREE_WEBINAR.sessionId;
  return (
    <article
      className={cn(
        "grid items-center gap-6 overflow-hidden rounded-[22px] border border-home-rule bg-home-card p-6 sm:p-10",
        hydro && "md:grid-cols-[1fr_38%]",
      )}
    >
      <div>
        <p className={cn(live.mono, "text-home-ink-3")}>
          <time dateTime={session.startsAt}>{sessionDate(startAt)}</time>
          {session.tool && <> · {session.tool}</>}
        </p>
        <h3 className="font-editorial mt-3 text-4xl font-medium tracking-tight sm:text-5xl">
          {session.ideaName}
        </h3>
        <p className="mt-2 max-w-[48ch] leading-relaxed text-home-ink-2">
          {session.recap ||
            (hydro
              ? "A hydration coach for hikers. Explore the four planned screens, from setting up a hike to logging a sip on the trail."
              : session.oneLiner)}
        </p>
        <p className="mt-4 text-sm font-medium text-home-sage-ink">
          {registrantsOnly
            ? "Registered for the webinar? Check your email for the seven-day replay."
            : replay
              ? "Public replay available"
              : "Public replay pending"}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-5">
          {replay && (
            <Action
              action={{
                href: replay,
                label: "Watch the replay",
                external: true,
              }}
            />
          )}
          <Link
            href={hydro ? FREE_HUB_HREF : `/ideas/${session.ideaSlug}`}
            className={cn(textLink, "text-home-orange-ink")}
          >
            {hydro
              ? "Explore the HydroTrail session"
              : `Explore the ${session.ideaName} idea`}
          </Link>
        </div>
      </div>
      {hydro && (
        <figure className="flex flex-wrap items-center justify-center gap-3 rounded-2xl bg-home-sage px-4 py-5">
          <div className="hidden w-36 xl:block">
            <ScreenSketch kind="setup" />
          </div>
          <div className="w-36">
            <ScreenSketch kind="hike" />
          </div>
          <figcaption className="w-full text-center text-xs text-home-sage-ink">
            HydroTrail concept
          </figcaption>
        </figure>
      )}
    </article>
  );
}

function renderSection(
  section: LiveHubSection,
  schedule: ReturnType<typeof hubScheduleAt>,
) {
  const { discriminant, value } = section;
  switch (discriminant) {
    case "howTheyFit":
      return (
        <section className="mx-auto max-w-[1120px] px-5 py-12 sm:px-10 sm:py-16">
          <p className={cn(live.mono, "text-[#6B6457]")}>{value.eyebrow}</p>
          <h2 className="font-editorial mt-3 max-w-[820px] text-[34px] leading-[1.06] font-medium tracking-[-0.015em] sm:text-5xl">
            {value.title}{" "}
            <em className="font-normal text-home-orange italic">
              {value.accent}
            </em>
          </h2>
          <div className="mt-5 max-w-[720px] space-y-4 text-[15px] leading-relaxed text-[#6B6457] sm:text-base">
            {value.paragraphs.map((paragraph, index) => (
              <p key={index}>{liveHubText(paragraph)}</p>
            ))}
          </div>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            <div className="rounded-2xl border border-home-rule bg-home-card p-6">
              <p className="font-mono text-xs tracking-[0.08em] text-home-orange-ink uppercase">
                01 · YouTube Live
              </p>
              <h3 className="font-editorial mt-2 text-2xl font-medium">
                Free webinar
              </h3>
              <p className="mt-1.5 text-sm text-[#6B6457]">{value.free}</p>
            </div>
            <div className="rounded-2xl border border-home-rule bg-home-card p-6">
              <p className="font-mono text-xs tracking-[0.08em] text-home-orange-ink uppercase">
                02 · Paid workshop on Zoom
              </p>
              <h3 className="font-editorial mt-2 text-2xl font-medium">
                {BUILD_ALONG.title}
              </h3>
              <p className="mt-1.5 text-sm text-[#6B6457]">{value.paid}</p>
            </div>
            <div className="rounded-2xl border border-home-rule bg-home-card p-6">
              <p className="font-mono text-xs tracking-[0.08em] text-home-orange-ink uppercase">
                03 · Any weekend
              </p>
              <h3 className="font-editorial mt-2 text-2xl font-medium">
                {value.weekend.title}
              </h3>
              <p className="mt-1.5 text-sm text-[#6B6457]">
                {value.weekend.body}
              </p>
            </div>
          </div>
        </section>
      );
    case "replays":
      return (
        <section className="mx-auto max-w-[1120px] px-5 pb-10 sm:px-10 sm:pb-14">
          <h2 className="font-editorial mb-4 text-[28px] font-medium tracking-tight sm:text-3xl">
            {value.title}
          </h2>
          <div className="grid overflow-hidden rounded-2xl border border-home-rule bg-home-card sm:grid-cols-2">
            <div className="border-home-rule p-5 sm:border-r sm:p-6">
              <p className="font-mono text-[11px] tracking-[0.08em] text-[#6B6457] uppercase">
                {value.free.label}
              </p>
              <p className="font-editorial mt-1.5 text-[22px]">
                {liveHubText(value.free.title)}
              </p>
              <p className="mt-2 text-sm text-[#6B6457]">
                {liveHubText(value.free.body)}
              </p>
            </div>
            <div className="border-t border-home-rule p-5 sm:border-t-0 sm:p-6">
              <p className="font-mono text-[11px] tracking-[0.08em] text-[#6B6457] uppercase">
                {value.paid.label}
              </p>
              <p className="font-editorial mt-1.5 text-[22px]">
                {value.paid.title}
              </p>
              <p className="mt-2 text-sm text-[#6B6457]">{value.paid.body}</p>
            </div>
          </div>
          <p className="mt-3 text-sm text-[#6B6457]">{value.note}</p>
        </section>
      );
    case "forNotFor":
      return (
        <section className="mx-auto grid max-w-[1120px] gap-6 px-5 pb-10 sm:grid-cols-2 sm:px-10 sm:pb-14">
          <div className="rounded-2xl border border-home-rule bg-home-card p-7">
            <p className={cn(live.mono, "text-home-orange-ink")}>
              {value.forYou.title}
            </p>
            <ul className="mt-3 space-y-2.5 text-[15px] leading-relaxed text-home-ink">
              {value.forYou.items.map((line, index) => (
                <li key={index} className="relative pl-7">
                  <span
                    aria-hidden
                    className="absolute top-2 left-0 block h-2 w-3.5 rotate-[-45deg] border-b-2 border-l-2 border-home-orange"
                  />
                  {line}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-home-rule bg-home-sunk p-7">
            <p className={cn(live.mono, "text-[#6B6457]")}>
              {value.notForYou.title}
            </p>
            <ul className="mt-3 space-y-2.5 text-[15px] leading-relaxed text-home-ink">
              {value.notForYou.items.map((line, index) => (
                <li key={index} className="relative pl-7">
                  <span
                    aria-hidden
                    className="absolute top-0 left-1 text-[22px] text-[#6B6457]"
                  >
                    ×
                  </span>
                  {line}
                </li>
              ))}
            </ul>
          </div>
        </section>
      );
    case "host":
      return (
        <section className="pb-10 sm:pb-14">
          <HostBlock body={hostBody(value.body)} />
        </section>
      );
    case "pastSessions":
      return (
        schedule.archive.length > 0 && (
          <section className="mx-auto max-w-[1120px] space-y-5 px-5 sm:px-10">
            <h2 className="font-editorial text-[32px] font-medium tracking-tight sm:text-[40px]">
              {value.eyebrow}
            </h2>
            {schedule.archive.map((build) => (
              <BuildExample key={build.session.id} build={build} />
            ))}
          </section>
        )
      );
    case "freeRightNow":
      return (
        <section className="mx-auto max-w-[1120px] px-5 pb-10 sm:px-10 sm:pb-14">
          <div
            className={cn(
              live.panel,
              "flex flex-wrap items-center justify-between gap-8 p-5 sm:p-10",
            )}
          >
            <div className="max-w-[560px]">
              <p className={cn(live.mono, "text-[#c9bfae]")}>{value.eyebrow}</p>
              <h2 className="font-editorial mt-2.5 text-[28px] leading-tight font-medium text-white sm:text-3xl">
                {value.title}{" "}
                <em className="font-normal text-home-orange-light italic">
                  {value.accent}
                </em>
              </h2>
              <p className="mt-2.5 text-sm text-[#c9bfae]">{value.body}</p>
            </div>
            <div className="flex w-full flex-wrap items-center gap-4 sm:w-auto">
              <LiveButton
                href={STARTER_KIT_HREF}
                variant="secondary"
                className="h-auto min-h-[52px] px-3 py-2 text-center whitespace-normal sm:px-6"
              >
                Open the Starter Kit
              </LiveButton>
              <Link
                href={STARTUP_IDEAS_HREF}
                className="text-sm text-white underline underline-offset-2"
              >
                Browse ideas with a free account
              </Link>
            </div>
          </div>
        </section>
      );
    case "faq":
      return (
        <LiveFaq
          heading={value.title}
          items={hubFaqItems(value, schedule.events)}
        />
      );
  }
}

export default async function LiveHubPage() {
  await connection();
  const now = readLiveClockMs();
  const schedule = hubScheduleAt(now);
  const { events } = schedule;
  const needsSeats = events.some(
    (event) => event.kind === "workshop" && event.phase !== "pre_sale",
  );
  const [copy, seats] = await Promise.all([
    getLiveHub(),
    needsSeats ? loadSeatsInfo() : seatsFromSold(null),
  ]);
  const cards = events.map((event) => sessionCard(event, now, seats));
  const first = cards.find((card) => card.action);
  const featured = first ?? cards[0];
  const { hero, finalCta } = copy;

  return (
    <div
      className={`${newsreaderEditorial.variable} theme-cream min-h-screen bg-home-paper text-home-ink`}
      style={{ colorScheme: "light" }}
    >
      <PersistLiveAttrib />
      <main>
        <header className="mx-auto grid max-w-[1120px] items-center gap-8 px-5 pt-[104px] pb-10 sm:px-10 sm:pt-36 sm:pb-16 lg:grid-cols-[1fr_29%]">
          <div className="min-w-0">
            <p className={cn(live.mono, "text-home-orange-ink")}>
              {hero.eyebrow}
            </p>
            <h1 className="font-editorial mt-4 text-[clamp(31px,9.9vw,74px)] leading-[1.02] font-medium tracking-[-0.025em]">
              {hero.title}{" "}
              <em className="font-normal text-home-orange italic">
                {hero.accent}
              </em>
            </h1>
            <p className="mt-4 max-w-[53ch] leading-normal sm:leading-relaxed text-pretty text-home-ink-2 sm:text-xl">
              {hero.intro}
            </p>
            <p className="mt-4 font-semibold">
              {featured ? (
                <>
                  {featured.title} · {eventTime(featured.event)}
                </>
              ) : (
                "New dates coming soon"
              )}
            </p>
            {!first &&
              hero.paragraphs.map((line) => (
                <p key={line} className="mt-1 text-sm text-home-ink-2">
                  {line}
                </p>
              ))}
            <HubActions action={first?.action} />
          </div>
          <Image
            src="/image/john-portrait.webp"
            alt="John Iseghohi, your host"
            loading="eager"
            width={1000}
            height={1250}
            sizes="(min-width: 1024px) 300px, 1px"
            className="hidden w-full rounded-[22px] object-cover lg:block"
          />
        </header>

        {cards.length > 0 && (
          <section className="mx-auto max-w-[1120px] space-y-5 px-5 pb-10 sm:px-10">
            <h2 className="font-editorial text-[32px] font-medium tracking-tight sm:text-[40px]">
              {copy.upcoming.eyebrow}
            </h2>
            {cards.map((card) => (
              <SessionCard
                key={
                  card.event.kind === "webinar"
                    ? card.event.session.id
                    : card.event.kind
                }
                card={card}
              />
            ))}
          </section>
        )}
        {copy.sections.map((section) => (
          <Fragment key={section.discriminant}>
            {renderSection(section, schedule)}
          </Fragment>
        ))}

        <section className="mx-auto flex max-w-[760px] flex-col items-center px-5 pb-24 text-center sm:px-10">
          <h2 className="font-editorial text-[34px] leading-tight font-medium tracking-tight sm:text-5xl">
            {first ? (
              <>
                {finalCta.title}{" "}
                <em className="font-normal text-home-orange italic">
                  {finalCta.accent}
                </em>
              </>
            ) : (
              <>
                Get the next{" "}
                <em className="font-normal text-home-orange italic">
                  session dates.
                </em>
              </>
            )}
          </h2>
          <HubActions action={first?.action} />
        </section>
      </main>
    </div>
  );
}
