/// <reference types="vite/client" />
import type { AuthProviderMaterializedConfig } from "@convex-dev/auth/server";
import { register as registerRateLimiter } from "@convex-dev/rate-limiter/test";
import { convexTest, type TestConvex } from "convex-test";
import { describe, expect, test } from "vitest";
import {
  AVATAR_MAX_BYTES,
  AVATAR_UPLOADS_PER_HOUR,
  googleAvatarUrl,
  sniffAvatarMime,
} from "../../lib/account/avatar";
import { api } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { createOrUpdateAuthUser } from "../authUser";
import schema from "../schema";

const modules = import.meta.glob("/convex/**/*.ts");

type T = TestConvex<typeof schema>;

const GOOGLE_PHOTO = "https://lh3.googleusercontent.com/a/ACg8ocFounder=s96-c";
const GOOGLE_PHOTO_256 = "https://lh3.googleusercontent.com/a/ACg8ocFounder=s256-c";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const WEBP = new TextEncoder().encode("RIFF\u0000\u0000\u0000\u0000WEBPVP8 ");
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

const googleProvider = { id: "google", type: "oidc" } as AuthProviderMaterializedConfig;

function bytes(view: Uint8Array): ArrayBuffer {
  return view.slice().buffer;
}

function setup() {
  const t = convexTest(schema, modules);
  registerRateLimiter(t);
  return t;
}

async function seedMember(t: T, input: { email: string; image?: string }) {
  return await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      email: input.email,
      emailVerificationTime: Date.now(),
      ...(input.image !== undefined ? { image: input.image } : {}),
    });
    const sessionId = await ctx.db.insert("authSessions", { userId, expirationTime: Date.now() + 3_600_000 });
    return { userId, sessionId };
  });
}

function asMember(t: T, member: { userId: Id<"users">; sessionId: Id<"authSessions"> }) {
  return t.withIdentity({ subject: `${member.userId}|${member.sessionId}`, issuer: "https://local.test" });
}

async function storedFiles(t: T) {
  return await t.run(async (ctx) => (await ctx.db.system.query("_storage").collect()).map((file) => file._id));
}

async function avatarRows(t: T) {
  return await t.run(async (ctx) => await ctx.db.query("profile_avatars").collect());
}

describe("WP118 avatar rules", () => {
  test("reads the image type from the bytes and refuses everything else", () => {
    expect(sniffAvatarMime(JPEG)).toBe("image/jpeg");
    expect(sniffAvatarMime(PNG)).toBe("image/png");
    expect(sniffAvatarMime(WEBP)).toBe("image/webp");
    expect(sniffAvatarMime(SVG)).toBeNull();
    expect(sniffAvatarMime(new Uint8Array([0xff, 0xd8]))).toBeNull();
    expect(sniffAvatarMime(new TextEncoder().encode("RIFF\u0000\u0000\u0000\u0000WAVE"))).toBeNull();
  });

  test("accepts only https Google profile photos and asks for a larger size", () => {
    expect(googleAvatarUrl(GOOGLE_PHOTO)).toBe(GOOGLE_PHOTO_256);
    expect(googleAvatarUrl("https://lh5.googleusercontent.com/a/x")).toBe("https://lh5.googleusercontent.com/a/x");
    expect(googleAvatarUrl(undefined)).toBeNull();
    expect(googleAvatarUrl("")).toBeNull();
    expect(googleAvatarUrl("http://lh3.googleusercontent.com/a/x=s96-c")).toBeNull();
    expect(googleAvatarUrl("https://evil.example/a.png")).toBeNull();
    expect(googleAvatarUrl("https://lh3.googleusercontent.com.evil.example/a")).toBeNull();
    expect(googleAvatarUrl("javascript:alert(1)")).toBeNull();
    expect(googleAvatarUrl("not a url")).toBeNull();
  });
});

describe("WP118 profile avatar", () => {
  test("defaults to the Google photo for a Google account and the placeholder otherwise", async () => {
    const t = setup();
    const google = await seedMember(t, { email: "google@example.test", image: GOOGLE_PHOTO });
    const email = await seedMember(t, { email: "email@example.test" });

    expect(await asMember(t, google).query(api.account.avatar.current, {})).toEqual({
      source: "google", url: GOOGLE_PHOTO_256, googleAvailable: true,
    });
    expect(await asMember(t, email).query(api.account.avatar.current, {})).toEqual({
      source: "none", url: null, googleAvailable: false,
    });
    expect(await avatarRows(t)).toHaveLength(0);
  });

  test("refuses callers without a live session", async () => {
    const t = setup();
    const member = await seedMember(t, { email: "member@example.test" });
    await expect(t.query(api.account.avatar.current, {})).rejects.toThrow(/UNAUTHENTICATED/);
    await expect(t.action(api.account.avatar.upload, { bytes: bytes(JPEG) })).rejects.toThrow(/UNAUTHENTICATED/);
    await expect(t.mutation(api.account.avatar.removePhoto, {})).rejects.toThrow(/UNAUTHENTICATED/);

    await t.run(async (ctx) => ctx.db.delete("authSessions", member.sessionId));
    await expect(asMember(t, member).action(api.account.avatar.upload, { bytes: bytes(JPEG) })).rejects.toThrow(/UNAUTHENTICATED/);
    expect(await storedFiles(t)).toHaveLength(0);
  });

  test("an upload replaces the earlier upload and keeps one file", async () => {
    const t = setup();
    const member = await seedMember(t, { email: "member@example.test", image: GOOGLE_PHOTO });
    const asIt = asMember(t, member);

    await asIt.action(api.account.avatar.upload, { bytes: bytes(JPEG) });
    const first = await storedFiles(t);
    expect(first).toHaveLength(1);
    const view = await asIt.query(api.account.avatar.current, {});
    expect(view.source).toBe("upload");
    expect(view.url).toEqual(expect.any(String));
    expect(view.googleAvailable).toBe(true);

    await asIt.action(api.account.avatar.upload, { bytes: bytes(PNG) });
    const second = await storedFiles(t);
    expect(second).toHaveLength(1);
    expect(second[0]).not.toBe(first[0]);
    const rows = await avatarRows(t);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ userId: member.userId, source: "upload", storageId: second[0] });
    await t.run(async (ctx) => {
      // The stored type comes from the sniffed bytes.
      expect((await ctx.storage.get(second[0]))?.type).toBe("image/png");
    });
  });

  test("refuses empty, oversized and non-image uploads without storing anything", async () => {
    const t = setup();
    const member = await seedMember(t, { email: "member@example.test" });
    const asIt = asMember(t, member);

    await expect(asIt.action(api.account.avatar.upload, { bytes: new ArrayBuffer(0) })).rejects.toThrow(/AVATAR_EMPTY/);
    const oversized = new Uint8Array(AVATAR_MAX_BYTES + 1);
    oversized.set(JPEG);
    await expect(asIt.action(api.account.avatar.upload, { bytes: bytes(oversized) })).rejects.toThrow(/AVATAR_TOO_LARGE/);
    await expect(asIt.action(api.account.avatar.upload, { bytes: bytes(SVG) })).rejects.toThrow(/AVATAR_UNSUPPORTED_TYPE/);

    expect(await storedFiles(t)).toHaveLength(0);
    expect(await avatarRows(t)).toHaveLength(0);
  });

  test("switching to the Google photo or the placeholder deletes the uploaded file", async () => {
    const t = setup();
    const member = await seedMember(t, { email: "member@example.test", image: GOOGLE_PHOTO });
    const asIt = asMember(t, member);

    await asIt.action(api.account.avatar.upload, { bytes: bytes(JPEG) });
    await asIt.mutation(api.account.avatar.chooseGoogle, {});
    expect(await storedFiles(t)).toHaveLength(0);
    expect(await asIt.query(api.account.avatar.current, {})).toEqual({
      source: "google", url: GOOGLE_PHOTO_256, googleAvailable: true,
    });

    await asIt.action(api.account.avatar.upload, { bytes: bytes(WEBP) });
    await asIt.mutation(api.account.avatar.removePhoto, {});
    expect(await storedFiles(t)).toHaveLength(0);
    expect(await asIt.query(api.account.avatar.current, {})).toEqual({
      source: "none", url: null, googleAvailable: true,
    });
    const rows = await avatarRows(t);
    expect(rows).toHaveLength(1);
    expect(rows[0].storageId).toBeUndefined();
  });

  test("an account without a Google photo cannot choose it", async () => {
    const t = setup();
    const member = await seedMember(t, { email: "member@example.test" });
    await expect(asMember(t, member).mutation(api.account.avatar.chooseGoogle, {}))
      .rejects.toThrow(/AVATAR_NO_GOOGLE_PHOTO/);
    expect(await avatarRows(t)).toHaveLength(0);
  });

  test("a later Google sign-in refreshes the photo but never overrides a saved choice", async () => {
    const t = setup();
    const member = await seedMember(t, { email: "member@example.test", image: GOOGLE_PHOTO });
    const asIt = asMember(t, member);
    const signInWithGoogle = (picture: string) => t.run(async (ctx) => {
      await createOrUpdateAuthUser(ctx, {
        existingUserId: member.userId,
        type: "oauth",
        provider: googleProvider,
        profile: { email: "member@example.test", emailVerified: true, image: picture },
      });
    });

    await asIt.mutation(api.account.avatar.removePhoto, {});
    await signInWithGoogle("https://lh3.googleusercontent.com/a/ACg8ocNewer=s96-c");
    expect(await asIt.query(api.account.avatar.current, {})).toEqual({
      source: "none", url: null, googleAvailable: true,
    });

    await asIt.mutation(api.account.avatar.chooseGoogle, {});
    await signInWithGoogle("https://lh3.googleusercontent.com/a/ACg8ocNewest=s96-c");
    expect((await asIt.query(api.account.avatar.current, {})).url)
      .toBe("https://lh3.googleusercontent.com/a/ACg8ocNewest=s256-c");
  });

  test("one member's changes never touch another's", async () => {
    const t = setup();
    const a = await seedMember(t, { email: "a@example.test", image: GOOGLE_PHOTO });
    const b = await seedMember(t, { email: "b@example.test" });

    await asMember(t, b).action(api.account.avatar.upload, { bytes: bytes(JPEG) });
    await asMember(t, a).mutation(api.account.avatar.removePhoto, {});

    expect((await asMember(t, b).query(api.account.avatar.current, {})).source).toBe("upload");
    expect(await storedFiles(t)).toHaveLength(1);
    expect((await asMember(t, a).query(api.account.avatar.current, {})).source).toBe("none");
  });

  test("limits uploads per account per hour", async () => {
    const t = setup();
    const member = await seedMember(t, { email: "member@example.test" });
    const asIt = asMember(t, member);
    for (let i = 0; i < AVATAR_UPLOADS_PER_HOUR; i += 1) {
      await asIt.action(api.account.avatar.upload, { bytes: bytes(JPEG) });
    }
    await expect(asIt.action(api.account.avatar.upload, { bytes: bytes(JPEG) })).rejects.toThrow();
    expect(await storedFiles(t)).toHaveLength(1);

    const other = await seedMember(t, { email: "other@example.test" });
    await asMember(t, other).action(api.account.avatar.upload, { bytes: bytes(JPEG) });
    expect(await storedFiles(t)).toHaveLength(2);
  });
});
