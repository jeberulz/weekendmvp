# WP121 Progress | Instagram IDEA enrolment

## 2026-12-15 · Setup

- Work on `codex/wp121-idea-guide-enrolment` from `7ec1932f`. New endpoint and focused tests only, plus operator notes. No changes to existing signup logic.
- The live 5-to-9 Starter has a published Add by API trigger and an immediate first email. The landing page explicitly selects that guide. The default website campaign would select a different automation.
- Blotato sends a fixed email and follower payload after the DM. A stored email skips its email gate. Disclose email use at the follow step and never infer consent from historical runs. No bulk import.
- Check the route with mocked vendor responses. Full checks are typecheck, lint, test, build and the project CI suite. Live validation is separate.
