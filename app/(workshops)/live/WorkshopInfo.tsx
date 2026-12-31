import { useState } from "react";
import Image from "next/image";
import { Check, Link2 } from "lucide-react";
import type { WorkshopDetails } from "@/lib/live/q1";
import { agendaTime } from "./workshop-time";
import s from "./workshops.module.css";

export function ShareWorkshop({ path }: { path: string }) {
  const [state, setState] = useState<"ready" | "copied" | "manual">("ready");
  const [url, setUrl] = useState("");
  async function copy() {
    const link = new URL(path, location.origin).href;
    setUrl(link);
    try {
      await navigator.clipboard.writeText(link);
      setState("copied");
    } catch {
      setState("manual");
    }
  }
  return (
    <div className="text-right">
      <button className={s.share} onClick={copy}>
        <Link2 size={17} aria-hidden />
        <span aria-live="polite">
          {state === "copied" ? "Link copied" : "Share workshop"}
        </span>
      </button>
      {state === "manual" && (
        <input
          type="text"
          readOnly
          aria-label="Workshop link"
          value={url}
          onFocus={(e) => e.target.select()}
        />
      )}
    </div>
  );
}

export function Portrait({ small = false }: { small?: boolean }) {
  return (
    <Image
      src="/image/john-portrait.webp"
      alt={small ? "" : "John Iseghohi at his computer"}
      width={1000}
      height={1250}
      sizes={small ? "49px" : "(max-width: 665px) 44px, 356px"}
    />
  );
}

export function WorkshopInfo({
  detail,
  startsAt,
  host,
}: {
  detail: WorkshopDetails;
  startsAt: number;
  host: string;
}) {
  const agenda = [
    [0, 20, "Live demo", detail.demo],
    [20, 40, "Exercise", detail.exercise],
    [40, 55, "Q&A", detail.questions],
    [
      55,
      60,
      "What’s next",
      "John closes the free workshop with an optional paid offer.",
    ],
  ] as const;
  return (
    <div className={s.about}>
      <section className={s.sect}>
        <h2>What you’ll leave with</h2>
        {detail.takeaways.map((t) => (
          <div className={s.take} key={t}>
            <Check size={18} aria-hidden />
            <span>{t}</span>
          </div>
        ))}
      </section>
      <section className={s.sect}>
        <h2>Inside the hour</h2>
        <div className={s.kicker}>London time</div>
        {agenda.map(([from, to, name, description]) => (
          <div key={name} className={s.agenda}>
            <span>{agendaTime(startsAt, from, to)}</span>
            <div>
              <b>{name}</b>
              <p>{description}</p>
            </div>
          </div>
        ))}
      </section>
      <section className={s.sect}>
        <h3>Who it’s for</h3>
        <p>{detail.audience}</p>
        <h3>What to bring</h3>
        <p>{detail.prerequisites}</p>
        <h3>Meet your host</h3>
        <p>I’m John Iseghohi, also known as Sir Rulz. {host}</p>
      </section>
    </div>
  );
}
