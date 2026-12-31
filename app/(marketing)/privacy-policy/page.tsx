import type { Metadata } from "next";

import { Container } from "@/components/home/ui";
import { NavExternalLink } from "@/components/primitives/NavExternalLink";
import { LegalSectionRow } from "@/components/public/LegalPage";
import { PageHeader } from "@/components/public/PageHeader";
import { PRIVACY_MEMBERSHIP } from "@/lib/legal/content";
import { legalPagesVisible } from "@/lib/legal/status";
import { newsreaderEditorial } from "@/lib/fonts";
import { cn } from "@/lib/utils";

const DESCRIPTION =
  "Privacy Policy for Weekend MVP. Learn about how we handle cookies, analytics, and your data.";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: DESCRIPTION,
  authors: [{ name: "John Iseghohi" }],
  alternates: { canonical: "/privacy-policy" },
  openGraph: {
    type: "website",
    url: "/privacy-policy",
    title: "Privacy Policy | Weekend MVP",
    description: DESCRIPTION,
    images: [
      {
        url: "/image/og-image.png",
        width: 1200,
        height: 630,
        alt: "Weekend MVP — ship your product in 48 hours",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Privacy Policy | Weekend MVP",
    description: DESCRIPTION,
    images: ["/image/og-image.png"],
  },
};

/**
 * Ported from privacy-policy.html. The legacy page had no table of contents
 * or anchor ids; ids are added per section heading so deep links are possible
 * (e.g. /privacy-policy#email-collection).
 */
function SectionRow({
  id,
  heading,
  children,
}: {
  id: string;
  heading: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="grid scroll-mt-28 grid-cols-1 gap-4 border-t border-home-rule py-8 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-12"
    >
      <h2
        id={`${id}-heading`}
        className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-home-ink-3 md:text-xs"
      >
        {heading}
      </h2>
      <p className="max-w-[680px] text-base leading-[1.65] text-home-ink-2">
        {children}
      </p>
    </section>
  );
}

export default function PrivacyPolicyPage() {
  return (
    <div
      className={cn(
        newsreaderEditorial.variable,
        "theme-desk relative min-h-screen overflow-x-clip bg-home-paper font-sans text-home-ink selection:bg-home-orange-light/40",
      )}
    >
      <main id="main">
        <PageHeader
          title="Privacy Policy"
          meta={["Last updated: 28 Nov 2026"]}
          size="md"
          className="pb-10 lg:pb-12"
        />

        <Container className="pb-20 lg:pb-28">
          <SectionRow id="cookies-and-analytics" heading="Cookies and Analytics">
            We use Google Analytics to understand how visitors interact with
            our site. This helps us improve the user experience. Analytics
            cookies are only loaded after you provide explicit consent.
          </SectionRow>

          <SectionRow id="your-choices" heading="Your Choices">
            You can accept, reject, or customize your cookie preferences at any
            time using the cookie consent banner. Your preferences are saved in
            your browser&apos;s localStorage and will persist for 1 year.
          </SectionRow>

          <SectionRow id="data-collection" heading="Data Collection">
            When you consent to analytics, we collect anonymized usage data
            including page views, time on site, and interaction events. This
            data is processed by Google Analytics and is subject to
            Google&apos;s privacy policy. With analytics enabled, Weekend MVP also
            stores product page types, visit counts and estimated focused time
            against your signed-in account in Convex. The site owner can see
            these alongside your email address and recent product actions.
            Account deletion removes this page activity.
          </SectionRow>

          <SectionRow id="email-collection" heading="Email Collection">
            When you sign up for the Weekend MVP Starter Kit, we collect your
            email address and first name through Beehiiv. This information is
            used to deliver the kit and occasional updates. When you create a
            Weekend MVP account, we use your verified email for sign-in and
            access to the ideas library. If you select the newsletter checkbox at signup, we record your choice
            after sign-in and add your verified address to the Weekend MVP audience
            in Beehiiv without a separate newsletter confirmation. We also identify
            existing Beehiiv contacts who have a verified site account. You can unsubscribe from those emails without losing
            your site account or ideas access. A previously unsubscribed
            Beehiiv contact is not reactivated by creating a site account.
          </SectionRow>

          <SectionRow id="payments" heading="Payments">
            When you buy a ship·able workshop seat, Stripe processes the
            payment through a Stripe Payment Link. Stripe collects your card
            details directly, and we never see or store your card number.
            Stripe sends us a record of the purchase: your email address, your
            Stripe customer id, the amount and currency, and the payment link
            used. We keep that record to confirm your purchase. We also add
            your email address to the ship·able workshop emails in Beehiiv,
            which you can unsubscribe from at any time. Stripe handles the data
            it holds under{" "}
            <NavExternalLink
              href="https://stripe.com/privacy"
              className="text-home-orange-ink underline underline-offset-4 transition-colors hover:text-home-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-home-orange-ink motion-reduce:transition-none"
            >
              Stripe&apos;s privacy policy
            </NavExternalLink>
            .
          </SectionRow>

          <SectionRow id="live-workshops" heading="Live workshops">
            If you accept analytics, we use a random browser identifier for up
            to 14 days to count workshop visits and form starts. We link a
            protected version of that identifier, the first workshop page and
            campaign labels to confirmed bookings to measure registration
            rates. We schedule deletion of these measurement records after
            15 days. You can book without accepting analytics.
            <br /><br />
            Live workshops (including the Build-Along) may be recorded. We may
            reuse the recording in a paid self-paced course. Unless you tell us
            you are happy to be shown, we blur or cut your name, camera, and
            chat messages in any published version.
          </SectionRow>

          {/* WP64-S9: a draft under the Terms' approval gate, hidden in production until approved. */}
          {legalPagesVisible() ? <LegalSectionRow section={PRIVACY_MEMBERSHIP} /> : null}

          <SectionRow id="contact" heading="Contact">
            If you have questions about this privacy policy, please contact us
            at{" "}
            <NavExternalLink
              href="https://cal.com/switchtoux"
              className="text-home-orange-ink underline underline-offset-4 transition-colors hover:text-home-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-home-orange-ink motion-reduce:transition-none"
            >
              cal.com/switchtoux
            </NavExternalLink>
            .
          </SectionRow>
        </Container>
      </main>
    </div>
  );
}
