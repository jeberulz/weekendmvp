// @vitest-environment jsdom
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { axe } from "vitest-axe";
import { AuthCard } from "../../components/auth/AuthCard";

vi.mock("@convex-dev/auth/react", () => ({
  useAuthActions: () => ({ signIn: vi.fn(), signOut: vi.fn() }),
}));

/** Document order of the card's controls, by a short label. */
function controlOrder(html: string) {
  const dom = load(html);
  return dom("button, input")
    .map((_, el) => {
      const node = dom(el);
      if (node.attr("type") === "checkbox") return "newsletter";
      if (node.attr("type") === "email") return "email";
      if (node.attr("type") === "submit") return "submit";
      if (node.text().includes("Continue with Google")) return "google";
      return node.text().trim();
    })
    .get();
}

describe("AuthCard (Figma 361:2)", () => {
  afterEach(cleanup);

  test("signup puts the newsletter checkbox under the email button, ticked by default", () => {
    const html = renderToStaticMarkup(<AuthCard mode="signup" returnTo="/startup-ideas" embedded />);
    expect(controlOrder(html).slice(0, 4)).toEqual(["google", "email", "submit", "newsletter"]);

    const checkbox = load(html)('input[type="checkbox"]');
    expect(checkbox).toHaveLength(1);
    expect(checkbox.attr("checked")).toBeDefined();
    // The checkbox applies to Google too, so it is not part of the email form.
    expect(checkbox.closest("form")).toHaveLength(0);
    expect(checkbox.closest("label").text()).toContain("Email me the Weekend MVP newsletter");
  });

  test("the idea-page gate shows the same order", () => {
    const html = renderToStaticMarkup(<AuthCard mode="signup" returnTo="/ideas/x" embedded gate />);
    expect(controlOrder(html).slice(0, 4)).toEqual(["google", "email", "submit", "newsletter"]);
  });

  test("login has no newsletter checkbox", () => {
    const html = renderToStaticMarkup(<AuthCard mode="login" returnTo="/dashboard" />);
    expect(load(html)('input[type="checkbox"]')).toHaveLength(0);
  });

  test("the checkbox is labelled, can be unticked and the card passes axe", async () => {
    const { container } = render(<AuthCard mode="signup" returnTo="/startup-ideas" embedded />);
    const checkbox = screen.getByRole("checkbox", { name: /newsletter and product updates/i }) as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(false);
    const results = await axe(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });
});
