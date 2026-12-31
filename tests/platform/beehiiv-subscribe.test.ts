import { afterEach, expect, test, vi } from "vitest";

import { beehiivSubscribe } from "../../lib/beehiiv";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

function mockFetch(status: number, body: unknown) {
  return vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), { status }),
  );
}

test("omits automation_ids from the Beehiiv call for a tag-only enrollment", async () => {
  vi.stubEnv("BEEHIIV_PUBLICATION_ID", "pub_test");
  vi.stubEnv("BEEHIIV_API_KEY", "key_test");
  const fetchMock = mockFetch(200, { data: { id: "sub_1" } });
  vi.stubGlobal("fetch", fetchMock);

  const result = await beehiivSubscribe({ email: "waitlist@example.com", automationIds: [] });
  expect(result.ok).toBe(true);
  expect(fetchMock).toHaveBeenCalledOnce();
  const sent = JSON.parse(String(fetchMock.mock.calls[0][1].body));
  expect(sent).not.toHaveProperty("automation_ids");
  expect(sent.send_welcome_email).toBe(false);
});

test("sends automation_ids when automations are requested", async () => {
  vi.stubEnv("BEEHIIV_PUBLICATION_ID", "pub_test");
  vi.stubEnv("BEEHIIV_API_KEY", "key_test");
  const fetchMock = mockFetch(200, { data: { id: "sub_1" } });
  vi.stubGlobal("fetch", fetchMock);

  const result = await beehiivSubscribe({ email: "normal@example.com", automationIds: ["aut_default"] });
  expect(result.ok).toBe(true);
  const sent = JSON.parse(String(fetchMock.mock.calls[0][1].body));
  expect(sent.automation_ids).toEqual(["aut_default"]);
});
