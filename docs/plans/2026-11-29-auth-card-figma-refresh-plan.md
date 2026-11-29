# Auth card refresh (Figma node 361:2): build plan

Date: 2026-11-29
Lane: **Small Fix**. One component, no data, auth or copy change.
Branch (when building): `fix/auth-card-newsletter-placement`, cut from `main`.
Status: **built 2026-11-29** on `fix/auth-card-newsletter-placement` (not committed).

Design: Figma `WeekendMVP`, frame "Startup Ideas | Weekend MVP" (`361:2`).

## What changed in the design

I compared the Figma frame with the live `/startup-ideas` page and with
`components/auth/AuthCard.tsx`. Only one thing changed. The rest already
matches the code.

| Area | Live today | Figma | Action |
|------|------------|-------|--------|
| Newsletter checkbox | Between the subtitle and "Continue with Google" | Below "Email me a sign-in link", 20px gap | **Move it** |
| Gap from subtitle to Google button | Checkbox, then `mt-8` | 32px | Keep `mt-8`. It gives 32px once the checkbox is gone |
| Card (440 wide, 40px padding, 16px radius, `#ddd4c4` border, `#fffdf9` fill) | `max-w-md p-10 rounded-2xl border-home-rule bg-home-card` | same | None |
| Heading (Newsreader 38px, italic orange tail) | `embedded` h2 at `sm:text-[38px]` with `<Em>` | same | None |
| Subtitle, Google button, OR rule, email label and input, submit button | 15px text, 52px pills, mono 11px labels | same | None |
| "Already have an account? Login" (32px above) | `mt-8` | same | None |
| "Newsletter signup is optional. Privacy Policy" (20px above) | `mt-5`, 12px | same | None |
| Small logo under the card | `mt-8`, `h-4 w-28` | same | None |
| Left column, nav, footer | — | same | None |

Checkbox row in Figma: 12px gap between box and text, box pushed down 4px,
14px text with 20px line height in `#4a453c`. Today's label already has
`gap-3`, `mt-1`, `text-sm` and `text-home-ink-2`, so only its position changes.

The Figma checkbox shows **ticked** in Chrome's default blue (`#0075ff`). The
owner confirmed that ticked is the new default (see Decisions).

## Build steps

1. **Move the checkbox** in `components/auth/AuthCard.tsx`.
   - Cut the `{currentMode === "signup" && (<label …>)}` block from above the
     Google button.
   - Paste it straight after the closing `</form>` and before the
     `aria-live` status `div`. Keep its `mt-5` (20px), which matches the Figma
     `pt-[20px]`.
   - Keep it outside the `<form>`. The checkbox is controlled state and applies
     to both Google and email, so it should not be part of the email form's
     submission.
   - Keep the native checkbox with no `accent-*` class. The blue in Figma is the
     browser default.
2. **No other markup changes.** The Google button's `mt-8` now sits right
   after the subtitle (or after the `buildFirst` note), which gives the 32px in
   the design.
3. **Where it shows up.** All three signup surfaces use the same component, so
   all three change together:
   - `/signup` (`app/signup/page.tsx`)
   - `/startup-ideas` gate (`app/startup-ideas/StartupIdeasGate.tsx`, embedded)
   - Idea page gate (`components/ideas/EmailGate.tsx`, embedded + `gate`)

   Login mode has no checkbox and does not change. The "Check your inbox" panel
   does not change.

## Decisions (owner, 2026-11-29)

1. **The checkbox starts ticked**, as in Figma. Recorded in `docs/wp/RULINGS.md`
   (2026-11-29, amends the WP107 note). Unticking it subscribes nobody.
2. **Built as designed.** The checkbox sits under the email button and still
   applies to Google sign-ups. Because it starts ticked, Google sign-ups are
   opted in unless the visitor unticks it first.

## Verification

- `npm run typecheck`, `npm test`. There is no render test for `AuthCard` today.
  Add one small test in `tests/auth/` that asserts the order in signup mode:
  Google button, then email submit, then newsletter checkbox. Also assert that
  login mode has no checkbox.
- Visually compare against the Figma frame at 1512px and at 375px on
  `/startup-ideas`, `/signup` and one idea page gate.
- Run the `a11y-check` skill on `AuthCard`. Check that keyboard focus order
  matches the visual order (Google → email → submit → checkbox → Login link),
  that the label wraps the input, and that the checkbox keeps a visible focus
  ring.
- Manual check: tick the box and use email sign-up. The magic link should land
  on `/dashboard/newsletter-opt-in`. Untick it and the link should go straight
  to the return target.

## Docs

`CLAUDE.md` and the WP docs don't describe where the checkbox sits, so no docs
need updating.
