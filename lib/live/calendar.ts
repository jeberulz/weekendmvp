export type CalendarInput = {
  sessionId: string;
  title: string;
  startsAt: string;
  endsAt: string;
  revision: number;
  generatedAt: number;
  invitation?: { organizer: string; attendee: string; cancel: boolean };
};

const instant = (value: number | string) =>
  new Date(value)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");

function escapeText(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/[,;]/g, "\\$&");
}

// RFC 5545 folds at 75 octets. A continuation space counts towards that limit.
function fold(line: string): string {
  let bytes = 0;
  let output = "";
  const encoder = new TextEncoder();
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    if (bytes + size > 75) {
      output += "\r\n ";
      bytes = 1;
    }
    output += ch;
    bytes += size;
  }
  return output;
}

function workshopEvent(input: CalendarInput, organizer?: string) {
  const { invitation } = input;
  if (!/^[a-z0-9-]+$/.test(input.sessionId)) throw new Error("Invalid session");
  const guests = invitation
    ? [
        `ORGANIZER:mailto:${invitation.organizer}`,
        `ATTENDEE;RSVP=FALSE:mailto:${invitation.attendee}`,
      ]
    : organizer
      ? [`ORGANIZER:mailto:${organizer}`]
      : [];
  if (guests.some((line) => /[\r\n]/.test(line)))
    throw new Error("Invalid recipient");
  return [
    "BEGIN:VEVENT",
    `UID:${input.sessionId}@weekendmvp.app`,
    `SEQUENCE:${input.revision}`,
    `DTSTAMP:${instant(input.generatedAt)}`,
    `DTSTART:${instant(input.startsAt)}`,
    `DTEND:${instant(input.endsAt)}`,
    `SUMMARY:${escapeText(input.title)}`,
    "LOCATION:Online",
    "DESCRIPTION:See your Weekend MVP confirmation email for joining details.",
    ...guests,
    `STATUS:${invitation?.cancel ? "CANCELLED" : "CONFIRMED"}`,
    "END:VEVENT",
  ];
}

// An iTIP request/cancellation is for one UID. A multi-date import is an
// ordinary calendar file with distinct VEVENTs and no scheduling method.
export function workshopCalendarFile(
  inputs: CalendarInput[],
  organizer?: string,
): string {
  if (
    !inputs.length ||
    new Set(inputs.map((item) => item.sessionId)).size !== inputs.length
  )
    throw new Error("Expected distinct workshop dates");
  if (inputs.length > 1 && inputs.some((item) => item.invitation))
    throw new Error("Use separate invitations for separate events");
  const { invitation } = inputs[0];
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Weekend MVP//Live//EN",
    ...(invitation
      ? [invitation.cancel ? "METHOD:CANCEL" : "METHOD:REQUEST"]
      : []),
    ...inputs.flatMap((item) => workshopEvent(item, organizer)),
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}

export function workshopCalendar(input: CalendarInput): string {
  return workshopCalendarFile([input]);
}
