"use client";

import { useSearchParams } from "next/navigation";

import { Container, Eyebrow } from "@/components/home/ui";
import { cn } from "@/lib/utils";

import styles from "./waitlist.module.css";

/** Confirmation state after a successful join (?joined=true). */
export function JoinedBanner() {
  const params = useSearchParams();
  if (params.get("joined") !== "true") return null;
  return (
    <div className="border-b border-home-rule bg-home-card">
      <Container className={cn(styles.wrap, "py-5")}>
        <p role="status" className="text-center text-[15px] leading-[1.6] text-home-ink">
          <Eyebrow className="mr-2 inline">You&rsquo;re on the list</Eyebrow>
          First access when the masterclass opens — watch your inbox.
        </p>
      </Container>
    </div>
  );
}
