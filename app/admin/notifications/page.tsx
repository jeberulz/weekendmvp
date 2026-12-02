import { FlaskConical } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import editorial from "@/components/admin/editorial/editorial.module.css";
import { BroadcastConsole } from "@/components/admin/notifications/BroadcastConsole";
import { assertEditorialRoutesEnabled } from "@/lib/editorial/runtime/route-guard";
import { requireBroadcastBackend } from "@/lib/notifications/admin-server";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  assertEditorialRoutesEnabled();
  return { title: { absolute: "Notifications — Weekend MVP" } };
}

export default function NotificationsAdminPage() {
  assertEditorialRoutesEnabled();
  return (
    <Suspense fallback={<p className="p-6 text-sm">Loading notifications…</p>}>
      <Loaded />
    </Suspense>
  );
}

async function Loaded() {
  const backend = await requireBroadcastBackend();
  const rows = await backend.list();
  return (
    <div className={cn(editorial.theme, editorial.root, "flex min-h-dvh flex-col")}>
      <a
        href="#notifications-main"
        className="sr-only z-50 rounded-md bg-(--ed-text) px-3 py-2 text-sm text-white focus:not-sr-only focus:absolute focus:left-3 focus:top-3"
      >
        Skip to main content
      </a>
      {backend.mode === "fixture" ? (
        <section aria-label="Environment" className="border-b border-(--ed-demo) bg-(--ed-demo-bg) px-4 py-2 text-sm text-(--ed-demo)">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <FlaskConical aria-hidden="true" className="size-4 shrink-0" />
            <strong className="font-semibold uppercase tracking-wide">Local demo — fictional data.</strong>
            <span>Nothing is sent to members.</span>
          </p>
        </section>
      ) : null}
      <header className="border-b border-(--ed-border) bg-(--ed-surface) px-4 py-3">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2">
          <p className="text-[0.9375rem] font-semibold">
            <span className="text-(--ed-text-2)">Weekend MVP</span>
            <span aria-hidden="true" className="px-1.5 text-(--ed-text-2)">/</span>
            Notifications
          </p>
          <p className="ml-auto text-xs text-(--ed-text-2)">{backend.mode === "fixture" ? "Local demo" : "Live · super admin only"}</p>
        </div>
      </header>
      <main id="notifications-main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 outline-hidden">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">Notifications</h1>
          <p className="mt-1 max-w-3xl text-sm text-(--ed-text-2)">
            Write a message for every member’s inbox: announcements, product updates and what’s new. Members see it under the
            bell in their workspace. Drafts stay private until you publish.
          </p>
        </div>
        <BroadcastConsole rows={rows} />
      </main>
    </div>
  );
}
