import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { beforeEach, test } from "node:test";
import { GET, POST } from "../../app/api/blotato/idea/route.ts";
import { GUIDE_AUTOMATION_ID } from "../../lib/beehiiv-client.ts";

const publication = "pub_5fbc631f-7950-4bac-80fe-80ba70dae2da";
const base = "https://api.beehiiv.com/v2/publications/" + publication;
const secret = randomBytes(32).toString("hex");
const email = "builder+idea@example.com";
const contact = { email, isFollower: true };
const subscription = { email, id: "sub_1234", status: "active" };
let calls, queue;

beforeEach((t) => {
  Object.assign(process.env, {
    VERCEL_ENV: "preview",
    BLOTATO_IDEA_SECRET: secret,
    BEEHIIV_API_KEY: "fake-key",
    BEEHIIV_PUBLICATION_ID: publication,
    BEEHIIV_GUIDE_AUTOMATION_ID: GUIDE_AUTOMATION_ID,
    BEEHIIV_DEFAULT_FORM_ID: "form_test",
  });
  calls = [];
  queue = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, ...options });
    const response = queue.shift();
    if (!response) throw new Error("Unexpected request");
    return response;
  });
});

async function submit(body = contact, auth = "Bearer " + secret, type = "application/json") {
  const result = await POST(new Request("https://example.com/api/blotato/idea", {
    method: "POST",
    headers: { Authorization: auth, "Content-Type": type },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
  assert.equal(await result.text(), "");
  assert.equal(result.headers.get("cache-control"), "no-store");
  return result.status;
}

test("reject missing or invalid credentials before parsing or contacting Beehiiv", async () => {
  for (const token of ["", "Bearer wrong", secret]) assert.equal(await submit("{", token), 401);
  delete process.env.BLOTATO_IDEA_SECRET;
  assert.equal(await submit(), 503);
  assert.equal(calls.length, 0);
});

test("fail closed for a mismatched publication, guide or missing server key", async () => {
  for (const name of ["BEEHIIV_PUBLICATION_ID", "BEEHIIV_GUIDE_AUTOMATION_ID", "BEEHIIV_API_KEY"]) {
    const saved = process.env[name];
    process.env[name] = "";
    assert.equal(await submit(), 503);
    process.env[name] = saved;
  }
  assert.equal(calls.length, 0);
});

test("require JSON, a confirmed follow and a valid address with no routing overrides", async () => {
  assert.equal(await submit(contact, undefined, "text/plain"), 415);
  for (const value of [
    "{", null, {}, { email }, { email, isFollower: null }, { email, isFollower: false },
    { email, isFollower: "true" }, { ...contact, automation_ids: ["other"] },
    { ...contact, email: null }, { ...contact, email: "bad" },
    { ...contact, email: "two@example.com\nother@example.com" },
    " ".repeat(2050) + JSON.stringify(contact),
  ]) assert.equal(await submit(value), 422);
  assert.equal(calls.length, 0);
});

test("new follower enters the guide with no generic welcome or reactivation", async () => {
  queue.push(new Response(null, { status: 404 }),
    Response.json({ data: { ...subscription, status: "validating" } }));
  assert.equal(await submit({ ...contact, email: " Builder+IDEA@Example.com " }), 202);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].method, "GET");
  assert.equal(calls[0].url, base + "/subscriptions/by_email/builder%2Bidea%40example.com");
  assert.equal(calls[1].method, "POST");
  assert.equal(calls[1].url, base + "/subscriptions");
  assert.deepEqual(JSON.parse(calls[1].body), {
    email, form_id: "form_test", automation_ids: [GUIDE_AUTOMATION_ID],
    send_welcome_email: false, reactivate_existing: false,
    utm_source: "instagram", utm_medium: "blotato-dm", utm_campaign: "5-to-9-starter", utm_term: "IDEA",
  });
  for (const call of calls) {
    assert.equal(call.headers.Authorization, "Bearer fake-key");
    assert.equal(call.cache, "no-store");
    assert.equal(call.redirect, "error");
    assert.equal(call.signal, calls[0].signal);
  }
});

test("active subscriber enters by subscription ID without resubscribing", async () => {
  queue.push(Response.json({ data: subscription }), Response.json({ data: { id: "aj_1234", automation_id: GUIDE_AUTOMATION_ID, subscription_id: subscription.id } }));
  assert.equal(await submit(), 202);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, base + "/automations/" + GUIDE_AUTOMATION_ID + "/journeys");
  assert.deepEqual(JSON.parse(calls[1].body), { subscription_id: subscription.id });
});

test("never write to inactive, suppressed, pending or unrecognised subscriptions", async () => {
  for (const status of ["inactive", "unsubscribed", "pending", "validating", "bounced", "other"]) {
    queue.push(Response.json({ data: { ...subscription, status } }));
    assert.equal(await submit(), 204);
  }
  assert.ok(calls.every((call) => call.method === "GET"));
});

test("do not fall back to creation on errors or a mismatched lookup", async () => {
  for (const response of [
    new Response(null, { status: 429 }), new Response("<html>"), Response.json({}),
    Response.json({ data: { ...subscription, email: "someone@example.com" } }),
    undefined,
  ]) {
    queue.push(response);
    assert.equal(await submit(), 502);
  }
  assert.ok(calls.every((call) => call.method === "GET"));
});

test("no forced re-entry or blind retry on a conflict, rejection or ambiguous result", async () => {
  for (const lookup of [new Response(null, { status: 404 }), Response.json({ data: subscription })]) {
    queue.push(lookup, new Response(email, { status: 409 }));
    assert.equal(await submit(), 502);
  }
  queue.push(new Response(null, { status: 404 }), new Response("<html>"));
  assert.equal(await submit(), 502);
  assert.equal(calls.length, 6);
});

test("a successful HTTP status alone does not confirm a matching journey", async () => {
  queue.push(Response.json({ data: subscription }), Response.json({ data: { id: "aj_1234" } }));
  assert.equal(await submit(), 502);
  assert.equal(calls.length, 2);
});

test("production verifier is one-way, with an explicit kill switch and safe readiness", async () => {
  delete process.env.BLOTATO_IDEA_SECRET;
  assert.equal(GET().status, 503);
  process.env.VERCEL_ENV = "production";
  assert.deepEqual(await GET().json(), { ready: true });
  assert.equal(await submit(), 401);
  process.env.BLOTATO_IDEA_SECRET = "disabled";
  assert.equal(await submit(), 503);
  assert.deepEqual(await GET().json(), { ready: false });
  assert.equal(calls.length, 0);
});
