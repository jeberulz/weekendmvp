/** Data shared by the admin importer and the server. Never include ticket keys,
 * responses to custom questions, phone numbers, or meeting links here. */
export type LumaGuest = {
  email: string;
  status: "approved" | "pending" | "waitlist";
  checkedIn: boolean;
  joined: boolean;
};

export type LumaImport = {
  slug: string;
  title: string;
  startsAt: number;
  guests: LumaGuest[];
};

export type LumaEventStats = Omit<LumaImport, "guests"> & {
  approved: number;
  pending: number;
  waitlist: number;
  checkedIn: number;
  joined: number;
  overlap: number;
  updatedAt: number;
};

export type LumaReport = {
  canMatch: boolean;
  updatedAt?: number;
  error?: string;
  events: LumaEventStats[];
  people: number;
  overlap: number;
  combined: number;
};

export type LumaCommand =
  | { kind: "import"; event: LumaImport }
  | { kind: "remove"; slug: string };

export function lumaSlug(input: string) {
  const value = input
    .trim()
    .replace(/^https:\/\/(?:www\.)?(?:luma\.com|lu\.ma)\//i, "")
    .split(/[?#]/)[0]
    .replace(/\/$/, "");
  if (!/^[\w-]{1,160}$/.test(value) || value === "weekend-mvp")
    throw Error("Invalid Luma event URL");
  return value;
}

export function lumaStatus(input: string): LumaGuest["status"] | null {
  switch (input.trim().toLowerCase().replace(/[- ]/g, "_")) {
    case "approved":
    case "going":
      return "approved";
    case "pending":
    case "pending_approval":
      return "pending";
    case "waitlisted":
    case "waitlist":
      return "waitlist";
    case "invited":
    case "declined":
    case "cancelled":
    case "canceled":
    case "session":
      return null;
    default:
      throw Error("Unrecognized Luma approval status");
  }
}

// Group tickets count once per email. Never infer attendance from registration
// or a virtual join click. Keep the strongest current status across tickets.
export function uniqueGuests(rows: LumaGuest[]) {
  const guests = new Map<string, LumaGuest>();
  const rank = { approved: 3, waitlist: 2, pending: 1 };
  for (const row of rows) {
    const email = row.email.trim().toLowerCase();
    if (email.length > 254 || !/^[^@\s]+@[^@\s]+$/.test(email))
      throw Error("Missing or invalid guest email");
    const old = guests.get(email);
    if (!old || rank[row.status] > rank[old.status])
      guests.set(email, { ...row, email });
    else if (row.status === old.status) {
      old.checkedIn ||= row.checkedIn;
      old.joined ||= row.joined;
    }
  }
  return Array.from(guests.values());
}
