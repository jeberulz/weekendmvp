// Shared copy for the HTML and plain-text versions of each single-date email.
export type NoticeKind =
  | "reminder24"
  | "reminder1"
  | "update"
  | "replay"
  | "cancel"
  | "postponed";

type Notice = {
  label: string;
  subject: string;
  preview: string;
  heading: string;
  emphasis: string;
  intro: string;
  caption: string;
  tip?: [heading: string, body: string];
  signOff: string;
};

export function workshopNotice(
  kind: NoticeKind,
  startTime: string,
  firstName?: string,
): Notice {
  const name = firstName?.trim();
  function greet(line: string) {
    return name
      ? name + ", " + line
      : line.charAt(0).toUpperCase() + line.slice(1);
  }

  switch (kind) {
    case "reminder24":
      return {
        label: "Workshop reminder",
        subject: "Tomorrow at " + startTime,
        preview: "Here’s your private link and a quick way to get ready.",
        heading: "See you",
        emphasis: "tomorrow.",
        intro: greet(
          "bring an idea you’d like to try, or follow along with mine.",
        ),
        caption: "Your workshop",
        tip: [
          "One question to bring",
          "What’s the one thing you’re stuck on? Jot it down now so you can ask me during the workshop.",
        ],
        signOff: "See you there,",
      };
    case "reminder1":
      return {
        label: "Starting soon",
        subject: "Starting in one hour",
        preview: "Keep this email handy. Your joining link is inside.",
        heading: "We start",
        emphasis: "soon.",
        intro: greet("use this private link to join me when it’s time."),
        caption: "Today’s workshop",
        signOff: "See you in the room,",
      };
    case "replay":
      return {
        label: "Workshop replay",
        subject: "Your workshop replay",
        preview: "The recording is ready to watch whenever you have time.",
        heading: "Your replay is",
        emphasis: "ready.",
        intro: greet(
          "here’s the recording. You can watch the whole session or go back to a part you’d like to try again.",
        ),
        caption: "Recorded workshop",
        tip: [
          "Try it as you watch",
          "Pause at the first step you’d like to try. Spend five minutes on your own idea, then press play again.",
        ],
        signOff: "Thanks for making time,",
      };
    case "update":
      return {
        label: "Booking update",
        subject: "Workshop details updated",
        preview:
          "Your seat is saved. Use the latest details and calendar invite in this email.",
        heading: "A change to",
        emphasis: "your booking.",
        intro: greet(
          "your seat is still booked. Please use the time and joining link below instead of the ones in your earlier email.",
        ),
        caption: "Latest details",
        tip: [
          "Update your calendar",
          "Open the attached weekend-mvp.ics file to update this event. Your other bookings stay the same.",
        ],
        signOff: "See you there,",
      };
    case "postponed":
      return {
        label: "Postponed",
        subject: "Workshop postponed",
        preview:
          "Your seat is still reserved. I’ll email you when the new date is confirmed.",
        heading: "We need a",
        emphasis: "new date.",
        intro: greet(
          "I’m sorry we can’t meet on the date below. Your seat is still reserved. I’ll email you the replacement date and joining link as soon as they’re confirmed.",
        ),
        caption: "Previous date",
        tip: [
          "Remove the old date",
          "If the event is still on your calendar, use the attached cancellation to remove it. You don’t need to book again.",
        ],
        signOff: "Thanks for your patience,",
      };
    case "cancel":
      return {
        label: "Booking cancelled",
        subject: "Workshop booking cancelled",
        preview:
          "Reminders have stopped for this booking. Your other dates are unchanged.",
        heading: "Your booking is",
        emphasis: "cancelled.",
        intro: greet(
          "you’re no longer booked for this workshop. We’ve stopped its reminders. Your other dates haven’t changed.",
        ),
        caption: "Cancelled booking",
        tip: [
          "Check your calendar",
          "If this workshop still appears in your calendar, open the attached cancellation to remove it.",
        ],
        signOff: "Thanks,",
      };
  }
}
