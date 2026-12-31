// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/live/my/route";
import { GET } from "@/app/api/live/my/access/route";
import { guestLink, guestToken, readGuestToken } from "@/lib/live/guest-link";
import { Q1_SESSIONS } from "@/lib/live/q1";
import { calendars, timing } from "@/app/(workshops)/live/my-workshops/helpers";
const action = vi.hoisted(() => vi.fn());
vi.mock("convex/nextjs", () => ({ fetchAction: action, fetchQuery: vi.fn() }));
const key = "guest-access-key-32-character-minimum";
const origin = "https://www.weekendmvp.app";
const token = guestLink(key, "opaque", Date.now()).split("#")[1];
function post(data: object, cookie = "", from = origin) {
  vi.stubEnv("LIVE_REGISTER_SECRET", key);
  vi.stubEnv("WMVP_LIVE_FIXTURES", "");
  return POST(
    new Request(origin + "/api/live/my", {
      method: "POST",
      headers: {
        host: "www.weekendmvp.app",
        origin: from,
        "content-type": "application/json",
        cookie,
      },
      body: JSON.stringify(data),
    }),
  );
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
it("isolates a fragment exchange and requires a valid private session for reads and writes", async () => {
  const landing = GET();
  expect(landing.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
  expect(await landing.text()).toContain("history.replaceState");
  const read = { kind: "read" };
  expect((await post(read)).status).toBe(401);
  expect((await post({ kind: "exchange", token: token + "x" })).status).toBe(401);
  expect(
    (await post({ kind: "exchange", token: guestToken(key, "link", "opaque", Date.now() - 1) }))
      .status,
  ).toBe(401);
  const res = await post({ kind: "exchange", token });
  const header = res.headers.get("Set-Cookie")!;
  expect(header).toMatch(/HttpOnly/);
  expect(header).toMatch(/SameSite=strict/i);
  const cookie = header.split(";")[0];
  expect(cookie).not.toContain(token);
  expect(readGuestToken(key, "link", cookie.split("=")[1], Date.now())).toBeNull();
  expect((await post(read, cookie, "https://other.example")).status).toBe(401);
  expect((await post({ ...read, email: "someone@example.test" }, cookie)).status).toBe(400);
  expect(action).not.toHaveBeenCalled();
  action.mockResolvedValue({ schedule: { dates: [], email: "sam@example.test" } });
  const result = await post(read, cookie);
  expect(result.headers.get("Cache-Control")).toContain("no-store");
  const { view } = await result.json();
  const command = { kind: "cancel", sessionId: Q1_SESSIONS[0].id, revision: 1, version: 0, view };
  expect((await post({ ...command, view: "wrong" }, cookie)).status).toBe(401);
  expect((await post(command, cookie)).status).toBe(200);
  expect(JSON.parse(action.mock.calls.at(-1)?.[1].payload)).toMatchObject({
    anchor: "opaque",
    command: { kind: "cancel" },
  });
  expect((await post({ kind: "logout" }, cookie)).headers.get("Set-Cookie")).toContain("Max-Age=0");
});
it("uses the guest's local calendar day without exposing private data to providers", () => {
  const first = Q1_SESSIONS[0];
  const date = {
    sessionId: first.id,
    startsAt: Date.parse(first.startsAt),
    endsAt: Date.parse(first.endsAt),
    revision: 1,
    version: 0,
    state: "booked" as const,
    replay: false,
  };
  expect(timing(date, "Australia/Sydney").full).toBe("Sunday 17 January");
  const links = calendars(date, date.startsAt);
  expect(decodeURIComponent(links.file)).toContain("DTSTART:20270116T150000Z");
  expect(new URL(links.google).searchParams.get("dates")).toBe("20270116T150000Z/20270116T160000Z");
  expect(JSON.stringify(links)).not.toMatch(/meet.google|@example|api\/live/);
});
