import type { Metadata } from "next";

import { JsonLd } from "@/components/primitives/JsonLd";
import { ButtonLink, Container, Em, Eyebrow, TextLink } from "@/components/home/ui";
import { Icon } from "@/components/home/icons";
import { NewsletterSignupForm } from "@/components/newsletter/NewsletterSignupForm";
import { PageHeader } from "@/components/public/PageHeader";
import { InkBand, Section, SectionHeading } from "@/components/public/Sections";
import {
  NEWSLETTER_ARCHIVE,
  recentNewsletterIssues,
  type NewsletterIssue,
} from "@/lib/newsletter-archive";
import { SITE, buildGraph } from "@/lib/seo";

const TITLE = "The Weekend MVP Newsletter | Past Issues";
const DESCRIPTION =
  "Get startup ideas, AI workflows, and lessons from building products after work. Read past issues or subscribe for free.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  authors: [{ name: "John Iseghohi" }],
  alternates: { canonical: "/newsletter" },
  openGraph: {
    type: "website",
    url: `${SITE}/newsletter`,
    title: TITLE,
    description: DESCRIPTION,
    images: [
      {
        url: `${SITE}/image/og-image.png`,
        alt: "Weekend MVP — ship your product in 48 hours",
        type: "image/png",
        width: 1200,
        height: 630,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "The Weekend MVP Newsletter",
    description: DESCRIPTION,
    images: [`${SITE}/image/og-image.png`],
  },
};

const issueDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function IssueRow({ issue }: { issue: NewsletterIssue }) {
  const isoDate = new Date(issue.publishedAt).toISOString();
  return (
    <li className="border-b border-home-rule">
      <a
        href={issue.url}
        data-nl-card
        data-nl-date={isoDate.slice(0, 10)}
        className="group grid grid-cols-1 gap-2 rounded-[10px] py-5 transition-colors duration-200 ease-[cubic-bezier(0.25,1,0.5,1)] hover:bg-home-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-home-orange-ink motion-reduce:transition-none lg:grid-cols-[140px_minmax(0,1fr)_28px] lg:items-center lg:gap-6 lg:px-4 lg:py-[22px]"
      >
        <time
          className="font-mono text-[11px] uppercase tracking-[0.08em] text-home-ink-3 md:text-xs"
          dateTime={isoDate}
        >
          {issueDate.format(issue.publishedAt)}
        </time>
        <span className="flex flex-col gap-1.5">
          <span className="font-editorial text-[24px] leading-[1.15] text-home-ink text-balance md:text-[26px]">
            {issue.title}
          </span>
          {issue.description ? (
            <span className="line-clamp-2 max-w-[680px] text-[15px] leading-[1.55] text-home-ink-2">
              {issue.description}
            </span>
          ) : null}
        </span>
        <span aria-hidden="true" className="hidden text-home-ink lg:block">
          <Icon
            name="arrow"
            size={20}
            strokeWidth={1.75}
            className="transition-transform duration-200 ease-[cubic-bezier(0.25,1,0.5,1)] group-hover:translate-x-0.5 motion-reduce:transition-none"
          />
        </span>
      </a>
    </li>
  );
}

export default async function NewsletterPage() {
  const issues = await recentNewsletterIssues();
  const schema = buildGraph({
    "@type": "CollectionPage",
    name: "The Weekend MVP Newsletter",
    description: DESCRIPTION,
    url: `${SITE}/newsletter`,
    relatedLink: NEWSLETTER_ARCHIVE,
    mainEntity: issues.length ? {
      "@type": "ItemList",
      numberOfItems: issues.length,
      itemListElement: issues.map((issue, index) => ({
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": "Article",
          name: issue.title,
          url: issue.url,
          datePublished: new Date(issue.publishedAt).toISOString(),
        },
      })),
    } : undefined,
  });

  return (
    <>
      <JsonLd schema={schema} />

      <PageHeader
        align="center"
        title={
          <>
            The Weekend&nbsp;MVP <Em>Newsletter</Em>
          </>
        }
        description="Get startup ideas, AI workflows, and lessons from building products after work."
        className="pb-14 lg:pb-[72px]"
      >
        <NewsletterSignupForm
          utmCampaign="newsletter"
          className="mt-2 w-full max-w-[520px]"
        />
      </PageHeader>

      <Section labelledBy="past-sends" className="pt-4 lg:pt-6">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <SectionHeading id="past-sends">Past issues</SectionHeading>
          <TextLink href={NEWSLETTER_ARCHIVE} className="min-h-11">
            View full archive on Beehiiv
          </TextLink>
        </div>
        {issues.length > 0 && (
          <ol id="newsletter-grid" className="border-t border-home-ink">
            {issues.map((issue) => (
              <IssueRow key={issue.url} issue={issue} />
            ))}
          </ol>
        )}
      </Section>

      {/* Mid CTA */}
      <section aria-label="Browse startup ideas" className="pb-16 lg:pb-20">
        <Container className="flex flex-col items-center gap-4 text-center">
          <p className="text-[15px] text-home-ink-2">
            Want to build one of the ideas we feature?
          </p>
          <ButtonLink href="/startup-ideas" tone="secondary" arrow>
            Browse 45+ startup ideas
          </ButtonLink>
        </Container>
      </section>

      {/* Bottom CTA */}
      <InkBand labelledBy="newsletter-cta">
        <div className="flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex max-w-[640px] flex-col gap-3">
            <Eyebrow dark>Ready to ship?</Eyebrow>
            <h2
              id="newsletter-cta"
              className="font-editorial text-[34px] font-normal leading-[1.04] tracking-[-0.02em] text-balance lg:text-[48px]"
            >
              Stop reading. <Em dark>Start building.</Em>
            </h2>
            <p className="max-w-[560px] text-base leading-[1.55] text-home-d2 md:text-[17px]">
              Get the Weekend MVP Starter Kit and turn your idea into something
              real this weekend.
            </p>
          </div>
          <ButtonLink
            href="/starter-kit"
            tone="dark"
            className="w-full focus-visible:outline-home-orange-light lg:w-auto"
          >
            Get the Starter Kit
          </ButtonLink>
        </div>
      </InkBand>
    </>
  );
}
