# WP139 · Paid Build-Along integrity

## 1 January 2027 · Intake

Isolated branch `codex/wp139-paid-workshop-integrity` at `823f6b5f913a553bdd238be09f9bac48c04e61ce`. The root checkout has unrelated edits. WP138 is the baseline. WP126–137 free workshops remain separate.

Inspection found unconditional payment after failed seat acquisition, nonterminal refunds, replaceable attachment, discarded attachment results, unscoped first-row status reads and reuse of nonunique retired keys. The existing order, seat and count indexes support transactional checks without a migration. The old Next routes ignore negative bridge results, so a mixed-version deployment must fail closed for unsafe calls.
