import Link from "next/link";
import { Container } from "@/components/home/ui";
import { workshopHref } from "@/lib/live/workshop-links";

export type LiveHubEndCopy = {
  lead: string;
  linkLabel: string;
  href?: string;
};

export function LiveHubLine({
  src,
  copy,
}: {
  src: string;
  copy: LiveHubEndCopy;
}) {
  return (
    <Container className="pt-6">
      <p className="max-w-3xl text-[15px] leading-[1.6] text-home-ink-2">
        {copy.lead}{" "}
        <Link
          href={copy.href ?? workshopHref(src, "end")}
          className="font-medium text-home-orange-ink underline underline-offset-4 transition-colors hover:text-home-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-home-orange-ink motion-reduce:transition-none"
        >
          {copy.linkLabel}
          <span aria-hidden="true"> →</span>
        </Link>
      </p>
    </Container>
  );
}
