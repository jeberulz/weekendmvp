export const joinEarly = 10 * 60_000;

export type GuestDate = {
  sessionId: string;
  startsAt: number;
  endsAt: number;
  revision: number;
  version: number;
  inviteRevision?: number;
  state: "booked" | "available" | "postponed";
  attended?: boolean;
  replay: boolean;
};

export type GuestSchedule = {
  email: string;
  firstName?: string;
  now: number;
  dates: GuestDate[];
};

export type GuestCommand =
  | { kind: "read" }
  | {
      kind: "book" | "cancel" | "join" | "replay";
      sessionId: string;
      revision: number;
      version: number;
    };

export type GuestResult =
  | { schedule: GuestSchedule }
  | { url: string }
  | { error: "access" | "changed" | "limited" | "unavailable" };

export function canJoin(date: GuestDate, now: number) {
  return date.state === "booked" && now >= date.startsAt - joinEarly && now < date.endsAt;
}
