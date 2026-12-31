import {
  campaignParams,
  campaignValue,
  isExcludedLandingPath,
  sanitizeFirstTouch,
} from "@/lib/signup-attribution";
import { isTenantHost } from "@/lib/tenant-host";
import { trackEvent } from "@/lib/track";
import { forgetWorkshopVisit } from "./workshop-visit";
import { LIVE_ATTRIB_KEY, readLiveAttribFromSearch } from "./attrib";

type Tags = Record<string, string>;
type WorkshopAttribution = Partial<
  Record<"acquisition" | "placement" | "emailTouch", Tags>
>;
const KEY = LIVE_ATTRIB_KEY + ":workshops";
const UTM = Object.values(campaignParams);
const CLICK_IDS = ["gclid", "gbraid", "wbraid", "li_fat_id", "rdt_cid"];
let allowed = () => false;
let memory: WorkshopAttribution = {};

function clean(input: unknown, includeClicks = false): Tags {
  if (!input || typeof input !== "object") return {};
  const tags: Tags = {};
  for (const key of includeClicks ? [...UTM, ...CLICK_IDS] : UTM) {
    const value = campaignValue((input as Tags)[key]);
    if (value) tags[key] = value;
  }
  return tags;
}

function fromUrl(url: URL) {
  const tags: Tags = { ...readLiveAttribFromSearch(url.search) };
  for (const key of CLICK_IDS) {
    const value = url.searchParams.get(key);
    if (value) tags[key] = value;
  }
  return clean(tags, true);
}

function group(tags: Tags): keyof WorkshopAttribution {
  const medium = tags.utm_medium?.toLowerCase();
  if (medium === "site") return "placement";
  if (medium === "email" || medium === "newsletter") return "emailTouch";
  return "acquisition";
}

function priorAcquisition(): Tags {
  try {
    const touch = sanitizeFirstTouch(
      JSON.parse(localStorage.getItem("wmvp:first-touch") || "{}"),
      Date.now(),
    );
    const tags = clean(
      Object.fromEntries(
        Object.entries(campaignParams).map(([key, param]) => [
          param,
          touch[key as keyof typeof campaignParams],
        ]),
      ),
    );
    if (group(tags) === "acquisition" && Object.keys(tags).length) return tags;
    if (touch.firstSearchSource)
      return { utm_source: touch.firstSearchSource, utm_medium: "organic" };
  } catch {
    /* Use current URL instead when cookies or storage are blocked. */
  }
  return {};
}

function eligible() {
  return (
    typeof window !== "undefined" &&
    allowed() &&
    !isExcludedLandingPath(location.pathname) &&
    !isTenantHost(location.host)
  );
}

export function readWorkshopAttribution(): WorkshopAttribution {
  if (!eligible()) return {};
  let stored = memory;
  if (!Object.keys(stored).length) {
    try {
      stored = JSON.parse(sessionStorage.getItem(KEY) ?? "{}") ?? {};
    } catch {
      /* Use the current document's in-memory copy. */
    }
  }
  const current = fromUrl(new URL(location.href));
  const result: WorkshopAttribution = {};
  for (const key of ["acquisition", "placement", "emailTouch"] as const) {
    const previous = clean(stored[key], key === "acquisition");
    if (Object.keys(previous).length) result[key] = previous;
  }
  if (Object.keys(current).length) {
    const key = group(current);
    if (key !== "acquisition") result[key] = clean(current);
    else result.acquisition ??= current;
  }
  if (!result.acquisition) {
    const prior = priorAcquisition();
    if (Object.keys(prior).length) result.acquisition = prior;
  }
  memory = result;
  try {
    if (Object.keys(result).length)
      sessionStorage.setItem(KEY, JSON.stringify(result));
  } catch {
    /* The form works without browser storage. */
  }
  return result;
}

// Browser extensions can leave a throwing stub in place of the analytics client.
// A confirmed registration must still display its success screen.
function record(name: string, values: Record<string, unknown>) {
  try {
    trackEvent(name, values);
  } catch {
    /* Optional analytics cannot affect navigation or booking. */
  }
}

function onPlacement(event: MouseEvent) {
  if (!eligible() || !(event.target instanceof Element)) return;
  const link = event.target.closest<HTMLAnchorElement>("a[href]");
  if (
    !link ||
    link.origin !== location.origin ||
    !["/live", "/5-to-9-starter"].includes(link.pathname)
  )
    return;
  const tags = fromUrl(new URL(link.href));
  if (group(tags) !== "placement") return;
  readWorkshopAttribution();
  record(
    link.pathname === "/live" ? "workshop_cta_click" : "starter_cta_click",
    {
      placement_source: tags.utm_source,
      placement_content: tags.utm_content,
    },
  );
}

export function captureWorkshopAttribution(
  consent: boolean | null,
  hasConsent: () => boolean,
) {
  allowed = () => consent === true && hasConsent();
  if (!allowed()) {
    memory = {};
    if (!hasConsent()) {
      forgetWorkshopVisit();
      try {
        sessionStorage.removeItem(KEY);
        sessionStorage.removeItem(LIVE_ATTRIB_KEY);
      } catch {
        /* Storage may be unavailable. */
      }
    }
    return;
  }
  readWorkshopAttribution();
  document.addEventListener("click", onPlacement, true);
  return () => {
    document.removeEventListener("click", onPlacement, true);
    allowed = () => false;
  };
}

export function trackWorkshopRegistration(
  sessionId: string,
  theme: string,
  startsAt?: number,
) {
  if (!eligible()) return;
  const { acquisition, placement, emailTouch } = readWorkshopAttribution();
  record("workshop_register", {
    workshop_session_id: sessionId,
    session_date:
      startsAt === undefined
        ? sessionId.slice(0, 10)
        : new Intl.DateTimeFormat("en-CA", {
            timeZone: "Europe/London",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }).format(startsAt),
    theme,
    ...clean(acquisition),
    placement_source: placement?.utm_source,
    placement_content: placement?.utm_content,
    email_content: emailTouch?.utm_content,
  });
}
