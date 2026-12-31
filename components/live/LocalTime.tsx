"use client";

import { useSyncExternalStore } from "react";

function subscribe(): () => void {
  return () => {};
}

function formatLocal(startMs: number, endMs?: number): string {
  const fmt = new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
  const time =
    endMs === undefined ? fmt.format(startMs) : fmt.formatRange(startMs, endMs);
  return `Your time · ${time}`;
}

/** The visitor's calendar date can differ from the London date. */
export function LocalTime({
  startMs,
  endMs,
  className,
}: {
  startMs: number;
  endMs?: number;
  className?: string;
}) {
  const label = useSyncExternalStore(
    subscribe,
    () => formatLocal(startMs, endMs),
    () => null,
  );

  if (!label) return null;
  return (
    <p className={className ?? "font-mono text-xs text-[#6B6457]"}>{label}</p>
  );
}
