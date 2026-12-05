import { Suspense } from "react";
import type { Metadata } from "next";

import { JsonLd } from "@/components/primitives/JsonLd";
import { newsreaderEditorial } from "@/lib/fonts";
import {
  SITE,
  breadcrumbSchema,
  buildGraph,
  organizationSchema,
  PERSON_ID,
  personSchema,
} from "@/lib/seo";

import { JoinedBanner } from "./JoinedBanner";
import { WAITLIST_DATE_MODIFIED, WAITLIST_DATE_PUBLISHED } from "./dates";
import {
  WaitlistFaq,
  WaitlistFinalCapture,
  WaitlistHero,
  WaitlistModules,
  WaitlistWhatYouGet,
} from "./_sections";

import styles from "./waitlist.module.css";

const SEO_TITLE = "Grok Bot Masterclass — Join the Waitlist";
const SEO_DESCRIPTION =
  "Run your 5-to-9 with an AI team. Join the waitlist for the full Grok Bot masterclass — every bot, every prompt, the setup John actually runs.";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: { absolute: SEO_TITLE },
    description: SEO_DESCRIPTION,
    authors: [{ name: "John Iseghohi" }],
    alternates: { canonical: "/grok-bot-masterclass" },
    openGraph: {
      type: "website",
      siteName: "Weekend MVP",
      url: `${SITE}/grok-bot-masterclass`,
      title: SEO_TITLE,
      description: SEO_DESCRIPTION,
      images: [
        {
          url: `${SITE}/image/og-image.png`,
          alt: "Weekend MVP — the Grok Bot Masterclass waitlist",
          type: "image/png",
          width: 1200,
          height: 630,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      site: "@weekendmvp",
      title: SEO_TITLE,
      description: SEO_DESCRIPTION,
      images: [`${SITE}/image/og-image.png`],
    },
  };
}

function buildWaitlistSchema() {
  return buildGraph(
    personSchema(),
    organizationSchema(),
    breadcrumbSchema([
      { label: "Home", href: `${SITE}/` },
      { label: "Grok Bot Masterclass", href: `${SITE}/grok-bot-masterclass` },
    ]),
    {
      "@type": "WebPage",
      "@id": `${SITE}/grok-bot-masterclass`,
      url: `${SITE}/grok-bot-masterclass`,
      name: "Grok Bot Masterclass — Join the Waitlist",
      description: SEO_DESCRIPTION,
      datePublished: WAITLIST_DATE_PUBLISHED,
      dateModified: WAITLIST_DATE_MODIFIED,
      isPartOf: { "@id": `${SITE}/#website` },
      about: { "@id": PERSON_ID },
      author: { "@id": PERSON_ID },
    },
  );
}

export default function GrokBotMasterclassPage() {
  return (
    <main
      id="waitlist-content"
      tabIndex={-1}
      className={`${newsreaderEditorial.variable} ${styles.page} min-h-screen bg-home-paper text-home-ink selection:bg-home-orange/18`}
    >
      <JsonLd schema={buildWaitlistSchema()} />

      <Suspense fallback={null}>
        <JoinedBanner />
      </Suspense>

      <WaitlistHero />
      <WaitlistModules />
      <WaitlistWhatYouGet />
      <WaitlistFaq />
      <WaitlistFinalCapture />
    </main>
  );
}
