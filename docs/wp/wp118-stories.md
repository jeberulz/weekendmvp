# WP118 · Site menu for signed-in members on phones

Work Package · `t3/mobile-dashboard-navigation`

Signed-in members lose the public hamburger menu when they reach the workspace. On phones the workspace offers only
the tab bar (Home, Ideas, Saved, Builds, Account), so Browse Ideas, Build With, Ideas For, Resources, Articles,
Newsletter and Starter Kit have no path. The owner asked that members keep the pages they see on the landing page.

- [x] **WP118-S1 · Workspace site menu.** The workspace header shows the shared site menu button on phones and tablets
  (below `lg`, where the tab bar shows). It opens the same drawer as public pages (`components/layout/MobileNav.tsx`, fed
  by `site-navigation.ts`), so the two lists cannot drift. In the workspace the drawer leaves out the Login, Sign up
  and Dashboard block: the tab bar and the Account sheet already own account actions.
- [x] **WP118-S2 · Idea reader member header.** Signed-in `/ideas/{slug}` pages use `IdeaMemberNav`, which has no
  site menu either. Below `md` it gets the same button, and the wordmark becomes the compact W mark (as in the
  workspace header, WP67-S6) so the Home, Ideas, Saved and Builds row keeps its room.
- [x] **WP118-S3 · Verify and document.** Add rendered tests for the menu in both places, run the standard checks and
  record the result. The desktop sidebar is out of scope; it still lists Starter Kit only.
