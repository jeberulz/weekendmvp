import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { cache } from "react";
import { Plus } from "lucide-react";
import { JsonLd } from "@/components/primitives/JsonLd";
import { newsreaderEditorial } from "@/lib/fonts";
import { readLiveHub } from "@/lib/landing/read-live-hub";
import { readWorkshopAvailability } from "@/lib/live/availability";
import { FREE_WEBINAR, LIVE_ASSETS } from "@/lib/live/config";
import { hubScheduleAt } from "@/lib/live/hub";
import { readLiveClockMs } from "@/lib/live/now";
import {
  workshopThemes,
  type WorkshopDetails,
  type WorkshopTheme,
} from "@/lib/live/q1";
import { workshopArt, workshopPath } from "@/lib/live/workshop-links";
import { SITE } from "@/lib/seo";
import { WorkshopBooking } from "./WorkshopBooking";
import { workshopTime } from "./workshop-time";
import styles from "./workshops.module.css";

function hostBody(text: string) {
  return LIVE_ASSETS.hostEveningsConfirmed
    ? `I build Weekend MVP around a full-time job, on evenings and Saturdays. ${text}`
    : text;
}

async function getLiveHub() {
  "use cache";
  return readLiveHub();
}

// Only editorial copy is shared across requests. The page and metadata use the same live snapshot.
export const snapshot = cache(async () => {
  await connection();
  const [copy, availability] = await Promise.all([
    getLiveHub(),
    readWorkshopAvailability().catch(() => null),
  ]);
  const now = readLiveClockMs();
  const schedule = hubScheduleAt(now, undefined, undefined, availability ?? {});
  const announced = availability ? schedule.announced : [];
  const dates = [...schedule.bookable, ...announced].sort(
    (a, b) => a.startsAt - b.startsAt,
  );
  return { ...schedule, dates, now, copy, outage: !availability };
});

type View = {
  hub: Awaited<ReturnType<typeof snapshot>>;
  theme?: WorkshopTheme;
  detail?: WorkshopDetails;
};

function matches(view: View) {
  return view.hub.dates.filter((row) =>
    view.detail
      ? row.id === view.detail.id
      : !view.theme || row.theme === view.theme,
  );
}

export function metadataFor(view: View): Metadata {
  const {
    hub: { copy },
    detail,
    theme,
  } = view;
  const dates = matches(view);
  const first = dates.find((d) => "revision" in d) ?? dates[0];
  const url = detail ? workshopPath(detail.id) : "/live";
  const title = detail
    ? `${detail.title} | Weekend MVP Live`
    : theme
      ? `${workshopThemes[theme]} | Weekend MVP Live`
      : copy.seoTitle;
  const description = first
    ? `${first.title} · ${workshopTime(first)}. ${"revision" in first ? "Free online workshop." : "Registration opens soon."} ${first.outcome}`
    : (detail?.outcome ?? copy.seoDescription);
  const subject = detail ?? first;
  const image =
    SITE + (subject ? workshopArt(subject.id).share : "/image/og-image.png");
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    ...(detail && !first ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      type: "website",
      siteName: "Weekend MVP",
      locale: "en_GB",
      url,
      title,
      description,
      images: [
        {
          url: image,
          alt: subject?.title ?? "Weekend MVP Live",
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
      images: [image],
    },
  };
}

export function WorkshopPage(view: View) {
  const { hub, theme, detail } = view;
  const { copy, bookable, unavailable, nextRefreshAt, outage, archive, dates } =
    hub;
  const events = matches(view)
    .filter((row) => "revision" in row && row.startsAt > hub.now)
    .map((row) => {
      const url = SITE + workshopPath(row.id);
      return {
        "@type": "EducationEvent",
        "@id": url,
        url,
        name: row.title,
        image: SITE + workshopArt(row.id).share,
        description: row.outcome,
        startDate: new Date(row.startsAt).toISOString(),
        endDate: new Date(row.endsAt).toISOString(),
        eventStatus: "https://schema.org/EventScheduled",
        eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
        location: { "@type": "VirtualLocation", url },
        organizer: { "@type": "Organization", name: "Weekend MVP", url: SITE },
        performer: { "@type": "Person", name: "John Iseghohi" },
        isAccessibleForFree: true,
      };
    });
  const host = copy.sections.find((block) => block.discriminant === "host");
  const replays = archive.filter((s) => s.replay || s.registrantsOnly);
  return (
    <div
      className={`${newsreaderEditorial.variable} theme-cream ${styles.paper}`}
    >
      {events.length > 0 && (
        <JsonLd
          schema={{ "@context": "https://schema.org", "@graph": events }}
        />
      )}
      <WorkshopBooking
        key={detail?.id ?? theme ?? "all"}
        detail={detail}
        theme={theme}
        dates={dates}
        bookable={bookable}
        unavailable={unavailable}
        nextRefreshAt={nextRefreshAt}
        outage={outage}
        hero={copy.hero}
        calendarHeading={copy.upcoming.eyebrow}
        host={hostBody(host?.value.body ?? "")}
        closingHeading={copy.finalCta.title}
      >
        {copy.sections.map(({ discriminant, value }) => {
          if (discriminant === "faq")
            return (
              <section key={discriminant} className={styles.faq}>
                <h2>{value.title}</h2>
                <div>
                  {value.items.map((item) => (
                    <details key={item.question}>
                      <summary>
                        {item.question}
                        <Plus size={18} aria-hidden />
                      </summary>
                      <p>{item.answer}</p>
                    </details>
                  ))}
                </div>
              </section>
            );
          if (discriminant === "pastSessions" && !detail && replays.length)
            return (
              <section key={discriminant} className={styles.sect}>
                <h2>{value.eyebrow}</h2>
                {replays.map(({ session, replay }) => (
                  <article key={session.id} className="py-4">
                    <h3>{session.ideaName}</h3>
                    {replay ? (
                      <a className={styles.link} href={replay}>
                        Watch the replay
                      </a>
                    ) : (
                      <p>Registered? Check your email for the replay.</p>
                    )}
                    {session.id === FREE_WEBINAR.sessionId && (
                      <Link className="ml-3 underline" href="/live/48-hours">
                        Explore the HydroTrail session
                      </Link>
                    )}
                  </article>
                ))}
              </section>
            );
          return null;
        })}
      </WorkshopBooking>
    </div>
  );
}
