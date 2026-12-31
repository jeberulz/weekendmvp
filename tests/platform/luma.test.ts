import { expect, test } from "vitest";
import { parseLumaCsv } from "@/lib/live/luma-csv";
import { lumaSlug } from "@/lib/live/luma";

test("only reporting columns survive a ticket-level export with quoted fields and a BOM", () => {
  const input = [
    "\uFEFFname,email,approval_status,checked_in_at,joined_at,answers",
    '"Jo, D",Jo@Example.test,approved,,2027-01-16T15:03:17Z,"private, ""answer""\nline"',
    "Jo,jo@example.test,approved,2027-01-16T15:00:00Z,,private",
    "B,wait@example.test,waitlist,,,",
    "C,pending@example.test,pending_approval,,,",
    "D,gone@example.test,declined,,,",
    "E,invite@example.test,invited,,,",
  ].join("\r\n");
  expect(parseLumaCsv(input)).toEqual([
    {
      email: "jo@example.test",
      status: "approved",
      checkedIn: true,
      joined: true,
    },
    {
      email: "wait@example.test",
      status: "waitlist",
      checkedIn: false,
      joined: false,
    },
    {
      email: "pending@example.test",
      status: "pending",
      checkedIn: false,
      joined: false,
    },
  ]);
  expect(
    parseLumaCsv(
      "Email Address,Approval Status,Checked In,Joined\na@b.co,Going,No,Yes",
    )[0],
  ).toMatchObject({ checkedIn: false, joined: true });
});

test("malformed or empty replacements fail closed and links stay on Luma", () => {
  for (const value of [
    "name\nPat",
    "email,status\nbad,approved",
    "email,status\na@b.co,unknown",
    'email,status\n"unterminated',
    "email,status\n",
    "email,status\na@b.co,approved,extra",
  ])
    expect(() => parseLumaCsv(value)).toThrow();
  expect(lumaSlug("https://lu.ma/test-name?private=drop")).toBe("test-name");
  for (const value of [
    "https://luma.com/weekend-mvp",
    "https://luma.com.fake/page",
    "javascript:alert(0)",
    "https://other.test/q",
  ])
    expect(() => lumaSlug(value)).toThrow();
});
