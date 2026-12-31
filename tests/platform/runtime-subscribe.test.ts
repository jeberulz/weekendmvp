import { afterEach, expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({ subscribe: vi.fn(), mutation: vi.fn(), after: vi.fn() }));
vi.mock("next/server", () => ({ after: state.after }));
vi.mock("@/lib/beehiiv", () => ({ beehiivSubscribe: state.subscribe }));
vi.mock("convex/browser", () => ({
  ConvexHttpClient: class { mutation = state.mutation; },
}));
import { POST } from "../../app/api/subscribe/route";

afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

test("subscribe HTTP sends the same canonical NFKC email to Beehiiv and the event log", async () => {
  vi.stubEnv("BEEHIIV_API_KEY", "test-only");
  vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "http://127.0.0.1:3310");
  state.subscribe.mockResolvedValue({ ok: true, status: 200, data: {} });
  const response = await POST(new Request("http://localhost/api/subscribe", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "　Ｍｅｍｂｅｒ＠Ｅｘａｍｐｌｅ．ＴＥＳＴ　" }),
  }));
  expect(response.status).toBe(200);
  expect(state.subscribe).toHaveBeenCalledWith(expect.objectContaining({ email: "member@example.test" }));
  expect(state.after).toHaveBeenCalledOnce();
  await state.after.mock.calls[0][0]();
  expect(state.mutation).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ email: "member@example.test" }));
});

test("normalization does not accept an invalid email or send an enrollment", async () => {
  const response = await POST(new Request("http://localhost/api/subscribe", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "　＠　" }),
  }));
  expect(response.status).toBe(400);
  expect(state.subscribe).not.toHaveBeenCalled();
  expect(state.after).not.toHaveBeenCalled();
});

test("an explicitly empty automation list enrolls tag-only, with no automation", async () => {
  vi.stubEnv("BEEHIIV_API_KEY", "test-only");
  vi.stubEnv("BEEHIIV_DEFAULT_AUTOMATION_ID", "aut_default");
  vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "http://127.0.0.1:3310");
  state.subscribe.mockResolvedValue({ ok: true, status: 200, data: {} });
  const response = await POST(new Request("http://localhost/api/subscribe", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "waitlist@example.com", automation_ids: [] }),
  }));
  expect(response.status).toBe(200);
  expect(state.subscribe).toHaveBeenCalledWith(expect.objectContaining({ automationIds: [] }));
  const payload = await response.json();
  expect(payload.routed_to).toEqual({ automation_ids: [], utm_campaign: "starter-kit", tags: [] });
});

test("a signup with no automation list still gets the default welcome automation", async () => {
  vi.stubEnv("BEEHIIV_API_KEY", "test-only");
  vi.stubEnv("BEEHIIV_DEFAULT_AUTOMATION_ID", "aut_default");
  vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "http://127.0.0.1:3310");
  state.subscribe.mockResolvedValue({ ok: true, status: 200, data: {} });
  const response = await POST(new Request("http://localhost/api/subscribe", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "normal@example.com" }),
  }));
  expect(response.status).toBe(200);
  expect(state.subscribe).toHaveBeenCalledWith(expect.objectContaining({ automationIds: ["aut_default"] }));
  const payload = await response.json();
  expect(payload.routed_to.automation_ids).toEqual(["aut_default"]);
});

test("an explicit allowlisted automation is honoured, and disallowed IDs fall back to the default", async () => {
  vi.stubEnv("BEEHIIV_API_KEY", "test-only");
  vi.stubEnv("BEEHIIV_DEFAULT_AUTOMATION_ID", "aut_default");
  vi.stubEnv("BEEHIIV_SHIPABLE_AUTOMATION_ID", "aut_shipable");
  vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "http://127.0.0.1:3310");
  state.subscribe.mockResolvedValue({ ok: true, status: 200, data: {} });
  const shipable = await POST(new Request("http://localhost/api/subscribe", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "shipable@example.com", automation_ids: ["aut_shipable"] }),
  }));
  expect(shipable.status).toBe(200);
  expect(state.subscribe).toHaveBeenCalledWith(expect.objectContaining({ automationIds: ["aut_shipable"] }));
  const disallowed = await POST(new Request("http://localhost/api/subscribe", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "bad@example.com", automation_ids: ["aut_not_allowed"] }),
  }));
  expect(disallowed.status).toBe(200);
  expect(state.subscribe).toHaveBeenCalledWith(expect.objectContaining({ automationIds: ["aut_default"] }));
});
