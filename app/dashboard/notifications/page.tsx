import type { Metadata } from "next";
import { NotificationsInbox, type InboxView } from "@/components/platform/notifications/NotificationsInbox";

/** WP120-S3. The member's inbox. `noindex` comes from the dashboard layout. */
export const metadata: Metadata = {
  title: "Notifications",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function viewParam(value: string | string[] | undefined): InboxView {
  return value === "all" ? "all" : "unread";
}

export default async function NotificationsPage({ searchParams }: { searchParams: SearchParams }) {
  const { view } = await searchParams;
  return (
    <div className="mx-auto w-full max-w-[760px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <header className="mb-8 flex flex-col gap-1.5">
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-home-ink-3">Inbox</p>
        <h1 className="font-editorial text-[34px] font-normal leading-[1.05] tracking-[-0.025em] text-home-ink sm:text-[42px]">
          Notifications
        </h1>
        <p className="text-[15px] text-home-ink-2">Announcements, product updates and what’s new on Weekend MVP.</p>
      </header>
      <NotificationsInbox view={viewParam(view)} />
    </div>
  );
}
