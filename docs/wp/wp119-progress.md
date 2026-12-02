# WP119 · Member site menu progress

The owner reported that signed-in members lose the hamburger menu once they reach the dashboard. On phones the
workspace tab bar and the Account sheet were the only navigation, so Browse Ideas, Build With, Ideas For, Resources,
Articles and Newsletter could not be reached. The owner asked for the landing page's menu on phones after sign-in. The
work starts from `main` at `ea061178`.

## Implementation

- `MobileNav` takes a `workspace` flag. With it, the drawer keeps every discovery link from `site-navigation.ts` and
  leaves out the Login, Sign up and Dashboard block. The member chrome owns workspace and account links. With the flag,
  the drawer and its overlay also stay still under reduced motion, like the workspace Account sheet.
- `WorkspaceShell` shows the menu button at the right of the sticky header below `lg`, where the tab bar replaces the
  sidebar. The search input drops its right padding below `sm`, where its `/` hint is hidden, so "Search 232 ideas"
  still fits at 320 pixels.
- `IdeaMemberNav` (signed-in `/ideas/{slug}`) shows the same button below `md`, which matches `MegaNav`. Below `sm` the
  wordmark becomes the W mark (WP67-S6). The Home, Ideas, Saved and Builds row gains room even with the button there.
- The desktop sidebar is unchanged. Its Resources group still lists Starter Kit only. If desktop members need the
  other public pages, that is a separate decision.

## Verification

- `tests/platform/wp119-member-site-menu.test.tsx` renders the workspace shell and the idea member header. It opens
  the menu from the header and checks every `SITE_NAV_SECTIONS` link, the four flat links and the absence of the
  auth block. It also checks focus return on close, the breakpoint classes and reduced motion. The public drawer keeps
  Login and Sign up.
- `npm run typecheck` passed. `npm run lint` reported 0 errors and 44 warnings, the same count as the WP117 baseline.
  The only warning in a changed file is the existing `react-hooks/set-state-in-effect` in `MobileNav`.
  `npm run build` passed. `VITEST_MAX_WORKERS=2 npm test` passed, with every Vitest and `node:test` suite green and 5
  existing skips. That includes 3,086 platform tests and 1,574 Convex tests.
- A scratch harness rendered the real components in jsdom with the compiled project CSS and photographed them in
  headless Chrome. The header was checked at 320, 390 and 820 pixels, the open and expanded drawer at 390 pixels and
  the idea header at 320 and 375 pixels. In the harness, jsdom reports a 1,024-pixel scrollbar, which narrowed the
  page behind the open drawer. Real browsers do not do this.
- The `a11y-check` skill named in `CLAUDE.md` is not in this repository or the session, so the review was manual. The
  menu buttons are named with "Open menu". Radix exposes the dialog state. The drawer is titled and closes with Escape
  or its close button, and focus returns to the trigger. The buttons are 44 pixels in the workspace and 40 pixels on
  idea pages, with the existing focus rings.

## Merge with `main` at `a103093b`

- PR #401 had already registered WP118 for the profile avatar, so the two packages had the same number. This package
  is now WP119. That includes the docs, code comments, test names, the `CLAUDE.md` note and the `PROJECT_STRATEGY.md`
  entry. Main's WP118 files are unchanged. `WorkspaceShell` merged cleanly: the avatar on the Account tab and the
  header menu button sit side by side.
- After the merge, `npm run typecheck` passed. `npm run lint` reported 0 errors and 44 warnings, and `npm run build`
  passed. `VITEST_MAX_WORKERS=2 npm test` passed, including 3,093 platform tests and 1,585 Convex tests, with the same
  5 skips.
