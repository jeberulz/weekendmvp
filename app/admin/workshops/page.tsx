import { convexAuthNextjsToken } from "@convex-dev/auth/nextjs/server";
import { fetchAction } from "convex/nextjs";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { WorkshopDashboard } from "@/components/admin/workshops/WorkshopDashboard";
import { api } from "@/convex/_generated/api";
import { assertEditorialRoutesEnabled } from "@/lib/editorial/runtime/route-guard";
import { workshopConnection } from "@/lib/live/availability";
import { manageLuma, manageWorkshop, refreshSubscribers } from "./_actions";

export const instant = false;
export const metadata = {
  title: { absolute: "Workshops — Weekend MVP Admin" },
  robots: { index: false, follow: false, noarchive: true, nocache: true },
};

async function Workshops() {
  await connection();
  const token = await convexAuthNextjsToken();
  if (!token) notFound();
  const data = await fetchAction(
    api.live.freeAdmin.overview,
    {},
    { token },
  ).catch(() => notFound());
  const websiteConnection = await workshopConnection();
  return (
    <WorkshopDashboard
      data={{
        ...data,
        websiteConnection,
        bookingReady: data.bookingReady && websiteConnection === "connected",
      }}
      manage={manageWorkshop}
      luma={manageLuma}
      refresh={refreshSubscribers}
    />
  );
}

export default function WorkshopsPage() {
  assertEditorialRoutesEnabled();
  return (
    <Suspense
      fallback={
        <p className="p-6" role="status">
          Loading workshops…
        </p>
      }
    >
      <Workshops />
    </Suspense>
  );
}
