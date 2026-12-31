import { CircleCheck, CircleDashed } from "lucide-react";
import { Card } from "@/components/admin/ai-costs/primitives";
import { workshopState, type WorkshopData } from "@/lib/live/workshop-admin";
import { small } from "./controls";

function connectionStep(data: WorkshopData) {
  const missing = [
    data.websiteConnection === "missing" && "Vercel",
    !data.bookingSetup?.signingKey && "Convex",
  ].filter(Boolean);
  if (missing.length)
    return `Set LIVE_REGISTER_SECRET in ${missing.join(" and ")}. Both need the same key of at least 32 characters. Redeploy the website after changing Vercel.`;
  if (data.websiteConnection !== "connected")
    return "The website couldn’t verify the connection. Check the Convex deployment and matching LIVE_REGISTER_SECRET values, then refresh.";
  return null;
}

export function BookingSetup({ data }: { data: WorkshopData }) {
  const { bookingSetup: setup, sessions, asOf } = data;
  const upcoming = sessions.filter(
    (s) =>
      s.endsAt > asOf && s.status !== "cancelled" && s.status !== "postponed",
  );
  const active = upcoming.some((s) => workshopState(s, asOf) === "open");
  if (data.bookingReady && (active || !upcoming.length)) return null;
  const email = [
    !setup?.deliveryKey && "LIVE_RESEND_API_KEY",
    !setup?.sender && "LIVE_RESEND_FROM",
  ].filter(Boolean);
  const steps = [
    { title: "Website connection", detail: connectionStep(data) },
    {
      title: "Confirmation emails",
      detail: email.length
        ? `Set ${email.join(" and ")} in Convex for your verified workshop sender.`
        : null,
    },
    {
      title: "Registration switch",
      detail: setup?.enabled
        ? null
        : "Set LIVE_REGISTRATION_ENABLED to true in Convex when the sender and room are ready.",
    },
  ];
  if (data.bookingReady)
    return (
      <Card>
        <p className="font-semibold">Website booking is set up</p>
        <p className="mt-1 text-sm">
          No dates are accepting registrations. Check the room, seat limit and
          cutoff in Settings before opening a date.
        </p>
      </Card>
    );
  const remaining = steps.filter((step) => step.detail).length;
  return (
    <section aria-label="Website booking setup">
      <Card>
        <details open={active}>
          <summary className="cursor-pointer text-sm font-medium">
            <span className="font-semibold">Website booking is off</span>
            {" · "}
            {remaining} setup {remaining === 1 ? "step" : "steps"} remaining
          </summary>
          <ol className="mt-3 grid gap-3 lg:grid-cols-3">
            {steps.map(({ title, detail }) => {
              const Icon = detail ? CircleDashed : CircleCheck;
              return (
                <li key={title} className="flex min-w-0 gap-2 text-sm">
                  <Icon
                    size={17}
                    aria-hidden
                    className={
                      detail
                        ? "mt-0.5 shrink-0"
                        : "mt-0.5 shrink-0 text-(--ed-success)"
                    }
                  />
                  <div className="min-w-0">
                    <strong className="font-medium">{title}</strong>
                    <p className={small + " mt-1 [overflow-wrap:anywhere]"}>
                      {detail ?? "Configured"}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </details>
        <p className={small + " mt-2"}>
          {active
            ? "Open dates can’t accept bookings until setup is complete."
            : "Choose “Registration opens soon” in Settings to save a private room and seat limit while keeping the date on the calendar."}
        </p>
      </Card>
    </section>
  );
}
