import type { HomeCopy } from "@/lib/landing/read-home";
import Link from "next/link";

import { startHereLinks } from "../content";
import { Container, Eyebrow } from "../ui";

/** Citeable “What is Weekend MVP” block + Start here links (SEO/AEO P1). */
export function WhatIs({ copy }: { copy: HomeCopy["whatIs"] }) {
  const { answerFirst } = copy;
  return (
    <section aria-labelledby="home-what-is-label" className="border-t border-home-rule bg-home-paper">
      <Container className="flex flex-col gap-6 py-10 md:gap-7 md:py-12 lg:flex-row lg:items-start lg:justify-between lg:gap-16">
        <div className="flex max-w-[720px] flex-col gap-3.5">
          <Eyebrow as="h2" id="home-what-is-label">
            {copy.title}
          </Eyebrow>
          <p id="home-what-is" className="text-[17px] leading-[1.6] text-home-ink-2 md:text-lg md:leading-[1.65]">
            {copy.intro}
          </p>
          {answerFirst.title.trim() && answerFirst.answer.trim() ? (
            <div className="mt-2">
              <h2 className="font-editorial text-[28px] font-normal leading-[1.15] tracking-[-0.02em] text-home-ink md:text-[32px]">
                {answerFirst.title}
              </h2>
              <p className="mt-4 text-base leading-[1.65] text-home-ink-2 md:text-[17px]">
                {answerFirst.answer}
              </p>
            </div>
          ) : null}
        </div>
        <nav aria-label={copy.navigation} className="flex shrink-0 flex-col gap-3 lg:min-w-[240px] lg:pt-1">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-home-orange-ink">{copy.navigation}</p>
          <ul className="flex flex-col gap-2.5">
            {startHereLinks(copy.startHere).map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="inline-flex text-[15px] font-medium text-home-ink underline decoration-home-rule underline-offset-4 transition-colors hover:text-home-orange-ink hover:decoration-home-orange-ink"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </Container>
    </section>
  );
}
