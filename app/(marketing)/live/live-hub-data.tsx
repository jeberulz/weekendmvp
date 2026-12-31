import { LIVE_ASSETS } from "@/lib/live/config";
import type { WorkshopCard } from "@/lib/live/hub";
import { SITE } from "@/lib/seo";

export const LIVE_HUB_PATH = "/live";

export function hostBody(text: string): string {
  return LIVE_ASSETS.hostEveningsConfirmed
    ? `I build Weekend MVP around a full-time job, on evenings and Saturdays. ${text}`
    : text;
}

export function scheduledEvents(workshops: WorkshopCard[], now: number) {
  return workshops
    .filter(({ startsAt }) => startsAt > now)
    .map((workshop) => {
      const url = `${SITE}/live?theme=${workshop.theme}#${workshop.id}`;
      return {
        "@type": "EducationEvent",
        "@id": url,
        url,
        name: workshop.title,
        description: workshop.outcome,
        startDate: new Date(workshop.startsAt).toISOString(),
        endDate: new Date(workshop.endsAt).toISOString(),
        eventStatus: "https://schema.org/EventScheduled",
        eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
        location: { "@type": "VirtualLocation", url },
        organizer: { "@type": "Organization", name: "Weekend MVP", url: SITE },
        performer: { "@type": "Person", name: "John Iseghohi" },
        isAccessibleForFree: true,
      };
    });
}
