import { lumaStatus, uniqueGuests, type LumaGuest } from "./luma";

// The file stays in the admin browser. Project to the four reporting fields
// before making a request, including when custom answers have quotes/newlines.
function* records(csv: string) {
  let row: string[] = [],
    cell = "",
    quoted = false,
    closed = false;
  for (let i = 0; i <= csv.length; i++) {
    const c = csv[i] ?? "\n";
    if (quoted) {
      if (c !== '"') cell += c;
      else if (csv[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === "," || c === "\n" || c === "\r") {
      row.push(cell.trim());
      cell = "";
      closed = false;
      if (row.length > 500) throw Error("Too many columns");
      if (c !== ",") {
        if (row.some(Boolean)) yield row;
        row = [];
      }
    } else if (closed) throw Error("Invalid CSV quoting");
    else if (c === '"' && !cell) quoted = true;
    else cell += c;
  }
  if (quoted) throw Error("Unclosed field");
}

function signal(value = "") {
  if (/^(?:true|yes|1|checked[ _-]?in|joined)$/i.test(value)) return true;
  if (
    /^(?:false|no|0|not[ _-]?(?:checked[ _-]?in|joined)|null|n\/a|-)?$/i.test(
      value,
    )
  )
    return false;
  if (/\d/.test(value) && Number.isFinite(Date.parse(value))) return true;
  throw Error("Unknown attendance value");
}

export function parseLumaCsv(text: string) {
  if (text.length > 2_000_000) throw Error("File too large");
  const rows = records(text.replace(/^\uFEFF/, ""));
  const header = rows
    .next()
    .value?.map((v) => v.toLowerCase().replace(/[^a-z0-9]/g, ""));
  if (!header) throw Error("Missing header");
  const column = (...names: string[]) =>
    header.findIndex((v) => names.includes(v));
  const email = column("email", "emailaddress", "useremail", "guestemail");
  const status = column("approvalstatus", "status", "registrationstatus");
  const check = column(
    "checkedinat",
    "checkedin",
    "checkinat",
    "checkinstatus",
  );
  const join = column("joinedat", "joined", "joinstatus", "joinedonlineat");
  if (email < 0 || status < 0) throw Error("Missing email or approval status");
  const guests: LumaGuest[] = [];
  for (const row of rows) {
    if (row.length !== header.length) throw Error("Incomplete row");
    const state = lumaStatus(row[status]);
    if (state)
      guests.push({
        email: row[email],
        status: state,
        checkedIn: signal(row[check]),
        joined: signal(row[join]),
      });
  }
  const result = uniqueGuests(guests);
  if (!result.length || result.length > 1500)
    throw Error("Expected 1 to 1500 guests");
  return result;
}
