import type { HomeCopy } from "@/lib/landing/read-home";
import Link from "next/link";

import type { SpotlightIdea } from "@/lib/home/types";
import { cn } from "@/lib/utils";
import { WeeklyPromptDeck } from "../client/WeeklyPromptDeck";
import { Icon } from "../icons";
import { TOOL_NAME, ToolLogo, type ToolKey } from "../tool-logos";
import { ButtonLink, Container, Em, Eyebrow } from "../ui";

type Tile = { key: ToolKey | "no-code"; href: string; name: string; count: number | null };

const TILES: { key: ToolKey | "no-code"; hub: string; countKey: string | null }[] = [
  { key: "cursor", hub: "cursor", countKey: "cursor" },
  { key: "claude", hub: "claude", countKey: "claude" },
  { key: "claudecode", hub: "claude-code", countKey: null },
  { key: "lovable", hub: "lovable", countKey: "lovable" },
  { key: "v0", hub: "v0", countKey: "v0" },
  { key: "replit", hub: "replit", countKey: "replit" },
  { key: "windsurf", hub: "windsurf", countKey: "windsurf" },
  { key: "no-code", hub: "no-code", countKey: "no-code" },
];

function ToolTile({ tile, hot }: { tile: Tile; hot: boolean }) {
  return (
    <Link
      href={tile.href}
      className={cn(
        "flex h-32 flex-col justify-between rounded-2xl border p-4 transition-colors lg:h-[200px] lg:rounded-[22px] lg:p-7",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-home-orange-ink",
        hot ? "border-home-ink bg-home-ink text-home-d1" : "border-home-rule bg-home-card text-home-ink hover:border-home-ink",
      )}
    >
      <span className="flex items-start justify-between">
        {tile.key === "no-code" ? (
          <span data-m="logo" className="flex">
            <Icon name="wand" size={34} strokeWidth={1.25} className="lg:size-16" />
          </span>
        ) : (
          <span data-m="logo" className="lg:hidden">
            <ToolLogo tool={tile.key} size={34} idSuffix={`wall-m-${tile.key}`} />
          </span>
        )}
        {tile.key !== "no-code" && (
          <span data-m="logo" className="hidden lg:block">
            <ToolLogo tool={tile.key} size={64} idSuffix={`wall-${tile.key}`} />
          </span>
        )}
        <Icon name="arrow" size={18} strokeWidth={1.75} className={cn("lg:size-[22px]", hot ? "text-home-d2" : "text-home-ink-3")} />
      </span>
      <span className="flex flex-col gap-1 lg:gap-1.5">
        <span className="font-editorial text-[22px] leading-none lg:text-[34px]">{tile.name}</span>
        <span className={cn("font-mono text-[10.5px] tracking-[0.08em] lg:text-xs", hot ? "text-home-d2" : "text-home-ink-3")}>
          {tile.count === null ? "BUILD GUIDE" : `${tile.count} IDEAS`}
        </span>
      </span>
    </Link>
  );
}

/** 05 · Works with the AI you already use, plus this week's prompts. */
export function BuildWithAI({ toolCounts, idea, copy }: { toolCounts: Record<string, number>; idea: SpotlightIdea | null; copy: HomeCopy["buildWithAi"] }) {
  const tiles: Tile[] = TILES.map((t) => ({
    key: t.key,
    href: `/build-with/${t.hub}`,
    name: t.key === "no-code" ? "No-code tools" : TOOL_NAME[t.key],
    count: t.countKey ? (toolCounts[t.countKey] ?? 0) : null,
  }));
  return (
    <section aria-labelledby="home-ai-title" data-scene="ai" className="bg-home-paper py-14 lg:py-24">
      <Container className="flex flex-col gap-7 lg:gap-12">
        <div data-m="head" className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <Eyebrow className="lg:hidden">{copy.eyebrow}</Eyebrow>
          <h2 id="home-ai-title" data-m="lines" className="max-w-[900px] font-editorial text-[48px] font-normal leading-[0.95] tracking-[-0.035em] text-home-ink lg:order-1 lg:text-[120px] lg:leading-[0.92] lg:tracking-[-0.04em]">
            {copy.title + " "}<Em>{copy.accent}</Em>
          </h2>
          <div className="flex flex-col gap-4 lg:order-2 lg:w-[300px] lg:gap-[18px] lg:pb-2.5">
            <Eyebrow className="max-lg:hidden">{copy.eyebrow}</Eyebrow>
            <p className="text-base leading-[1.55] text-home-ink-2 lg:text-[17px]">
              {copy.intro}
            </p>
          </div>
        </div>
        <ul data-m="tiles" className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-5">
          {tiles.map((tile, i) => (
            <li key={tile.key} data-m="tile">
              <ToolTile tile={tile} hot={i === 0} />
            </li>
          ))}
        </ul>

        {idea && idea.prompts.length > 0 && (
          <div data-m="panel" className="mt-2 flex flex-col gap-5 rounded-3xl bg-home-ink px-5 pb-6 pt-8 lg:relative lg:mt-4 lg:block lg:h-[620px] lg:overflow-hidden lg:rounded-[32px] lg:p-0">
            <div data-m="copy" className="flex flex-col gap-5 lg:absolute lg:left-16 lg:top-[72px] lg:w-[min(33%,400px)] lg:gap-6">
              <Eyebrow dark>{copy.prompts.eyebrow}</Eyebrow>
              <h3 data-m="lines" className="font-editorial text-[60px] font-normal leading-[0.92] tracking-[-0.04em] text-home-d1 lg:text-[92px]">
                {copy.prompts.first}
                <br />
                {copy.prompts.second}
                <br />
                <Em dark>{copy.prompts.accent}</Em>
              </h3>
              <p className="text-base leading-[1.55] text-home-d2 lg:max-w-[380px] lg:text-[17px]">
                {copy.prompts.intro + " "}{idea.shortTitle}{". " + copy.prompts.ending}
              </p>
              <ButtonLink href={`/ideas/${idea.slug}`} tone="dark" className="hidden w-fit lg:inline-flex">
                {copy.prompts.link}
              </ButtonLink>
            </div>

            <WeeklyPromptDeck key={idea.slug} prompts={idea.prompts} />
            <ButtonLink href={`/ideas/${idea.slug}`} tone="dark" className="w-full lg:hidden">
              {copy.prompts.link}
            </ButtonLink>
          </div>
        )}
      </Container>
    </section>
  );
}
