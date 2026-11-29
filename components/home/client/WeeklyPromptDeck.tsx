"use client";

import { useEffect, useRef, useState } from "react";

import type { Prompt } from "@/lib/home/types";
import { cn } from "@/lib/utils";
import { ToolLogo } from "../tool-logos";
import { CopyButton } from "./CopyButton";

const tools = ["cursor", "claudecode", "claude"] as const;
const positions = [
  "z-30 top-[96px] left-0 -rotate-1 lg:left-[3%] lg:top-[180px] lg:-rotate-[1.5deg]",
  "z-20 top-12 left-[2%] rotate-[1.5deg] lg:left-[10%] lg:top-[112px] lg:rotate-[2.5deg]",
  "z-10 top-0 left-[4%] rotate-[3deg] lg:left-[17%] lg:top-[52px] lg:rotate-[5deg]",
];

export function WeeklyPromptDeck({ prompts }: { prompts: Prompt[] }) {
  const cards = prompts.slice(0, 3);
  const count = cards.length;
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovering, setHovering] = useState(false);
  const deck = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (paused || hovering || count < 2 || !deck.current) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    function update() {
      clearInterval(timer);
      if (visible && !document.hidden && !motion.matches) {
        timer = setInterval(() => setActive((index) => (index + 1) % count), 8000);
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= 0.5;
      update();
    }, { threshold: 0.5 });
    observer.observe(deck.current);
    motion.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      observer.disconnect();
      motion.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [count, paused, hovering]);

  return (
    <div ref={deck} role="group" aria-label="Weekly build prompts"
      onFocusCapture={() => setPaused(true)}
      onPointerDownCapture={() => setPaused(true)}
      onPointerEnter={(event) => setHovering(event.pointerType === "mouse")}
      onPointerLeave={() => setHovering(false)}
      className="relative -mx-1.5 h-[365px] lg:absolute lg:inset-y-0 lg:left-[min(42%,520px)] lg:right-0 lg:mx-0 lg:h-auto">
      {cards.map((prompt, index) => {
        const position = (index - active + count) % count;
        const front = position === 0;
        const label = `Prompt ${index + 1} · ${prompt.title}`;
        return (
          <div key={index} data-m={front ? "front" : "deal"} className={cn(
            "absolute w-[96%] overflow-hidden rounded-[14px] border border-home-panel-rule bg-home-panel motion-safe:transition-[top,left,rotate] motion-safe:duration-500 lg:w-[min(81%,540px)] lg:rounded-2xl",
            positions[position],
            front && "shadow-[0_30px_50px_-24px_rgba(0,0,0,0.8)]",
          )}>
            <div className="flex items-center px-3.5 lg:px-4">
              <button type="button" aria-pressed={front} onClick={() => { setPaused(true); setActive(index); }}
                className="text-home-d1 after:absolute after:inset-0 aria-pressed:after:hidden flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-home-orange-light">
                <ToolLogo tool={tools[index]} size={15} idSuffix={`weekly-prompt-${index}`} />
                <span className="truncate font-mono text-[10px] tracking-[0.08em] text-home-d2 uppercase lg:text-[11px]">{label}</span>
              </button>
              {front && <CopyButton text={prompt.lines.join("\n")} label={`Copy prompt ${index + 1}: ${prompt.title}`}
                location="home-build-with-ai" className="ml-2 shrink-0 px-1 text-home-d2 hover:text-home-d1" />}
            </div>
            {front && (
              <div role="region" aria-label={prompt.title} tabIndex={0}
                className="h-[210px] overflow-y-auto overscroll-contain border-t border-home-panel-rule p-3.5 font-mono text-xs leading-[1.65] text-[#ede6da] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-home-orange-light lg:h-[300px] lg:p-[18px] lg:text-[13px]">
                {prompt.lines.map((line, i) => (
                  <div key={i} data-m="code" className="flex gap-2.5 lg:gap-3">
                    <span aria-hidden className="w-4 shrink-0 text-right text-home-d3">{i + 1}</span>
                    <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">{line}</span>
                  </div>
                ))}
              </div>
            )}
            {!front && <div aria-hidden className="h-12" />}
          </div>
        );
      })}
    </div>
  );
}
