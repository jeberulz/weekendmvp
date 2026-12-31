import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { cache } from "react";

import { HostBlock } from "@/components/live/HostBlock";
import { LiveButton } from "@/components/live/LiveButton";
import { LiveFaq } from "@/components/live/LiveFaq";
import { JsonLd } from "@/components/primitives/JsonLd";
import { newsreaderEditorial } from "@/lib/fonts";
import { readLiveHub } from "@/lib/landing/read-live-hub";
import { readWorkshopAvailability } from "@/lib/live/availability";
import { FREE_WEBINAR, LIVE_ASSETS } from "@/lib/live/config";
import { hubScheduleAt, type PastBuild } from "@/lib/live/hub";
import { readLiveClockMs } from "@/lib/live/now";
import { isWorkshopTheme, workshopThemes } from "@/lib/live/q1";
import { SITE } from "@/lib/seo";
import { ScreenSketch } from "./48-hours/hydrotrail-sketches";
import { LIVE_HUB_PATH, hostBody, scheduledEvents } from "./live-hub-data";
import { WorkshopBooking } from "./WorkshopBooking";
import { workshopTime } from "./workshop-time";

export const instant = false;

async function getLiveHub() {
  "use cache";
  return readLiveHub();
}

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// React cache shares this across metadata and the page only within one request.
// Editorial copy can be cached across requests. Booking eligibility cannot.
const snapshot = cache(async () => {
  await connection();
  const [copy, availability] = await Promise.all([
    getLiveHub(),
    readWorkshopAvailability().catch(() => null),
  ]);
  const now = readLiveClockMs();
  return {
    now,
    copy,
    outage: availability === null,
    ...hubScheduleAt(now, undefined, undefined, availability ?? {}),
  };
});

async function select({ searchParams }: Props) {
  const [hub, query] = await Promise.all([snapshot(), searchParams]);
  const theme = isWorkshopTheme(query.theme) ? query.theme : undefined;
  const workshops = theme
    ? hub.bookable.filter((row) => row.theme === theme)
    : hub.bookable;
  const announced = hub.outage
    ? []
    : hub.announced.filter((row) => !theme || row.theme === theme);
  return {
    ...hub,
    theme,
    workshops,
    announced,
    hasOtherDates:
      hub.bookable.length > workshops.length ||
      (!hub.outage && hub.announced.length > announced.length),
  };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { copy, workshops, announced, hasOtherDates } = await select(props);
  const first = workshops[0];
  const title = copy.seoTitle;
  const description = first
    ? `${first.title} · ${workshopTime(first)}. Join John Iseghohi for free. ${first.outcome}`
    : announced.length
      ? `${announced[0].title} · ${workshopTime(announced[0])}. Registration opens soon. ${announced[0].outcome}`
      : hasOtherDates
        ? "Explore the full Weekend MVP workshop calendar and get the free 5-to-9 Starter."
        : copy.seoDescription;
  const image = `${SITE}/image/og-image.png`;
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
        { url: image, alt: "Weekend MVP Live", width: 1200, height: 630 },
      ],
    },
    twitter: {
      card: "summary_large_image",
      site: "@weekendmvp",
      title,
      description,
      images: [image],
    },
  };
}

function Replay({ build }: { build: PastBuild }) {
  const { session, registrantsOnly, replay } = build;
  const hydro = session.id === FREE_WEBINAR.sessionId;
  return (
    <article className="flex flex-wrap items-center justify-between gap-6 border-t border-home-rule py-7">
      <div className="max-w-xl">
        <h3 className="font-editorial text-3xl font-medium tracking-tight">
          {hydro ? session.ideaName : session.title}
        </h3>
        <p className="mt-2 leading-relaxed text-home-ink-2">
          {session.recap ||
            (hydro
              ? "A hydration coach for hikers. Explore the four planned screens, from setting up a hike to logging a sip on the trail."
              : session.oneLiner)}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-4 text-sm font-semibold">
          {replay ? (
            <LiveButton external href={replay}>
              Watch the replay
            </LiveButton>
          ) : (
            <p className="text-home-sage-ink">
              {registrantsOnly
                ? "Registered? Check your email for the replay."
                : "Public replay pending"}
            </p>
          )}
          {session.ideaSlug && (
            <Link
              href={hydro ? "/live/48-hours" : `/ideas/${session.ideaSlug}`}
              className="text-home-orange-ink underline underline-offset-4"
            >
              {hydro
                ? "Explore the HydroTrail session"
                : `Explore the ${session.ideaName} idea`}
            </Link>
          )}
        </div>
      </div>
      {hydro && (
        <figure className="flex flex-wrap items-center justify-center gap-3 rounded-2xl bg-home-sage p-5">
          <div className="hidden w-32 xl:block">
            <ScreenSketch kind="setup" />
          </div>
          <div className="w-32">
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

export default async function LiveHubPage(props: Props) {
  const {
    now,
    copy,
    theme,
    workshops,
    announced,
    hasOtherDates,
    bookable,
    outage,
    archive,
    unavailable,
    nextRefreshAt,
  } = await select(props);
  const events = scheduledEvents(workshops, now);
  return (
    <main
      className={`${newsreaderEditorial.variable} theme-cream min-h-screen bg-home-paper text-home-ink`}
      style={{ colorScheme: "light" }}
    >
      {events.length > 0 && (
        <JsonLd
          schema={{ "@context": "https://schema.org", "@graph": events }}
        />
      )}
      <WorkshopBooking
        key={theme ?? "all"}
        workshops={workshops}
        bookable={bookable}
        unavailable={unavailable}
        nextRefreshAt={nextRefreshAt}
        outage={outage}
        themeTitle={theme && workshopThemes[theme]}
        announced={announced}
        hasOtherDates={hasOtherDates}
        hero={copy.hero}
        calendarHeading={copy.upcoming.eyebrow}
        closingHeading={copy.finalCta.title}
      >
        {copy.sections.map(({ discriminant, value }) => {
          switch (discriminant) {
            case "host":
              return (
                <section
                  key={discriminant}
                  className="mx-auto max-w-[1120px] px-5 py-10 sm:px-10 sm:py-14"
                >
                  <div className="flex flex-wrap items-center gap-6 rounded-[22px] bg-home-sunk p-6 sm:p-9">
                    {!LIVE_ASSETS.hostHeadshotUrl && (
                      <Image
                        src="/image/john-portrait.webp"
                        alt="John Iseghohi"
                        width={168}
                        height={210}
                        className="w-28 rounded-2xl sm:w-40"
                      />
                    )}
                    <div className="min-w-0 flex-1 basis-60 [&>div]:px-0">
                      <HostBlock body={hostBody(value.body)} />
                    </div>
                  </div>
                </section>
              );
            case "pastSessions":
              return (
                archive.length > 0 && (
                  <section
                    key={discriminant}
                    className="mx-auto max-w-[1120px] px-5 pt-6 sm:px-10"
                  >
                    <h2 className="mb-5 font-editorial text-4xl font-medium tracking-tight sm:text-5xl">
                      {value.eyebrow}
                    </h2>
                    {archive.map((build) => (
                      <Replay key={build.session.id} build={build} />
                    ))}
                  </section>
                )
              );
            case "faq":
              return (
                <LiveFaq
                  key={discriminant}
                  heading={value.title}
                  items={value.items}
                />
              );
          }
        })}
      </WorkshopBooking>
    </main>
  );
}
