// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ConvexError } from "convex/values";
import { getFunctionName, type FunctionReference } from "convex/server";
import type { ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { axe } from "vitest-axe";
import { AvatarPicture } from "@/components/platform/account/ProfileAvatar";
import { avatarErrorMessage, SettingsAvatar } from "@/components/platform/settings/SettingsAvatar";
import { AvatarPrepareFailure } from "@/lib/account/avatar-resize";

type View = { source: "upload" | "google" | "none"; url: string | null; googleAvailable: boolean };

const mocks = vi.hoisted(() => ({
  view: undefined as View | undefined,
  upload: vi.fn(),
  chooseGoogle: vi.fn(),
  removePhoto: vi.fn(),
  prepare: vi.fn(),
}));

vi.mock("convex/react", () => ({
  useQuery: () => mocks.view,
  useAction: () => mocks.upload,
  useMutation: (ref: FunctionReference<"mutation">) =>
    getFunctionName(ref).endsWith(":chooseGoogle") ? mocks.chooseGoogle : mocks.removePhoto,
}));
vi.mock("@/components/platform/home/module-states", () => ({
  PersonalModule: ({ children }: { children: ReactNode }) => children,
  ModuleSkeleton: ({ label }: { label: string }) => <p>{label}</p>,
}));
vi.mock("@/lib/account/avatar-resize", async (original) => ({
  ...(await original<typeof import("@/lib/account/avatar-resize")>()),
  prepareAvatar: mocks.prepare,
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  mocks.view = undefined;
});

const GOOGLE = "https://lh3.googleusercontent.com/a/x=s256-c";

describe("WP118 Settings profile photo", () => {
  test("a Google account shows its photo with Upload and Remove, and no axe violations", async () => {
    mocks.view = { source: "google", url: GOOGLE, googleAvailable: true };
    const { container } = render(<SettingsAvatar />);
    expect(screen.getByText("Showing your Google photo.")).toBeTruthy();
    expect(container.querySelector("img")?.getAttribute("src")).toBe(GOOGLE);
    expect(container.querySelector("img")?.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(screen.getByRole("button", { name: "Upload photo" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remove photo" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Use Google photo" })).toBeNull();
    const results = await axe(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });

  test("an email account starts on the placeholder and can only upload", () => {
    mocks.view = { source: "none", url: null, googleAvailable: false };
    const { container } = render(<SettingsAvatar />);
    expect(screen.getByText("No photo. A blank placeholder shows instead.")).toBeTruthy();
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["Upload photo"]);
  });

  test("uploading crops the file in the browser and sends the bytes", async () => {
    mocks.view = { source: "upload", url: "https://convex.example/avatar", googleAvailable: true };
    const prepared = new ArrayBuffer(4);
    mocks.prepare.mockResolvedValue(prepared);
    mocks.upload.mockResolvedValue(null);
    const { container } = render(<SettingsAvatar />);
    expect(screen.getByRole("button", { name: "Replace photo" })).toBeTruthy();

    const file = new File([new Uint8Array([1, 2, 3])], "me.heic", { type: "image/heic" });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input.hidden).toBe(true);
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => expect(mocks.upload).toHaveBeenCalledWith({ bytes: prepared }));
    expect(mocks.prepare).toHaveBeenCalledWith(file);
    await screen.findByText("Photo updated.");
    expect(screen.getByRole("status").textContent).toBe("Photo updated.");
  });

  test("Use Google photo and Remove photo call their mutations and announce the result", async () => {
    mocks.view = { source: "upload", url: "https://convex.example/avatar", googleAvailable: true };
    mocks.chooseGoogle.mockResolvedValue(null);
    mocks.removePhoto.mockResolvedValue(null);
    render(<SettingsAvatar />);

    fireEvent.click(screen.getByRole("button", { name: "Use Google photo" }));
    await screen.findByText("Now showing your Google photo.");
    expect(mocks.chooseGoogle).toHaveBeenCalledWith({});
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Replace photo" }));

    fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
    await screen.findByText("Photo removed. A blank placeholder shows instead.");
    expect(mocks.removePhoto).toHaveBeenCalledWith({});
  });

  test("a refusal shows as an alert in plain words", async () => {
    mocks.view = { source: "none", url: null, googleAvailable: false };
    mocks.prepare.mockResolvedValue(new ArrayBuffer(4));
    mocks.upload.mockRejectedValue(new ConvexError({ kind: "RateLimited", name: "avatarUpload", retryAfter: 1000 }));
    const { container } = render(<SettingsAvatar />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["x"], "me.png", { type: "image/png" })] } });

    expect((await screen.findByRole("alert")).textContent).toBe(
      "You’ve changed your photo a lot this hour. Try again later.",
    );
    expect(screen.getByRole("status").textContent).toBe("");
    expect((screen.getByRole("button", { name: "Upload photo" }) as HTMLButtonElement).disabled).toBe(false);
  });

  test("maps every refusal to member-facing copy", () => {
    expect(avatarErrorMessage(new AvatarPrepareFailure("source_too_large"))).toBe("That file is over 20 MB. Pick a smaller photo.");
    expect(avatarErrorMessage(new AvatarPrepareFailure("unreadable"))).toMatch(/couldn’t read that image/);
    expect(avatarErrorMessage(new ConvexError({ code: "AVATAR_UNSUPPORTED_TYPE" }))).toMatch(/JPG, PNG or WebP/);
    expect(avatarErrorMessage(new ConvexError({ code: "UNAUTHENTICATED" }))).toMatch(/Sign in again/);
    expect(avatarErrorMessage(new Error("raw server detail"))).toBe("We couldn’t save your photo. Try again.");
  });
});

describe("WP118 avatar picture", () => {
  test("falls back to the placeholder when the photo fails to load", () => {
    const { container } = render(
      <AvatarPicture url={GOOGLE} placeholder={<span data-testid="placeholder" />} className="size-8" />,
    );
    const image = container.querySelector("img") as HTMLImageElement;
    expect(image.getAttribute("alt")).toBe("");
    fireEvent.error(image);
    expect(screen.getByTestId("placeholder")).toBeTruthy();
    expect(container.querySelector("img")).toBeNull();
  });
});
