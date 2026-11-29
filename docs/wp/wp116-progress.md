# WP116 · Migration progress

The read-only inventory on 29 November 2026 found 231 member-visible ideas in the serving Convex deployment. Of these, 180 had four stored numeric ratings and 51 had incomplete ratings. One idea already carried a reviewed editorial scorecard. Among the other 230 ideas, 210 had at least one link in the checked-in MDX article and 20 require another source of research receipts. Two MDX articles contained an explicit score summary. Links and repeated score values alone do not establish source quality.

The per-idea operator inventory is a private CSV. It records the published slug, source, saved scores, existing method, number of distinct inline source URLs and disposition. The program manifest was committed before implementation.

## Operation

The operator command is `node --experimental-strip-types scripts/catalogue-scorecards.mjs`. Pass the exact deployment name. The live WeekendMVP backend is `first-squirrel-244`. Use `inventory` to produce a read-only per-idea report, then `plan` to assemble assessments. A plan can target selected slugs and a model budget. It records the article and score state observed at planning time. `canary` applies representative plan entries, `apply` reuses the saved plan for the remaining wave, and `rollback` restores its prior values where the entry still owns the current state. Supply `--plan PATH` and retain the private plan and receipts.

The scheduled job runs at 00:47, 06:47, 12:47 and 18:47 UTC. Each run selects at most eight due ideas with a maximum model reservation of USD 2.50. A complete scorecard is due for a freshness review after 90 days, a withheld assessment after 14 days, and a changed article as soon as it is picked up. Network and model failures leave the current values in place. The deployed article's hash anchors the assessment to its source.

The GitHub Actions job runs on main with a short-lived workload identity for this workflow. The production model key stays on the backend. Disabling the Refresh catalogue scorecards workflow pauses the schedule. Production rollback requires the deployment operator. The private pre-migration export includes file storage and passed ZIP integrity verification.

The integration rehearsal loaded the real 231-idea inventory from the production snapshot into an isolated test database. It applied a sample assessment to one scored and one unscored idea, verified both public and member scorecard data, replayed the same operation, and rolled it back. All 231 score states matched their initial values. The reviewed barber assessment was preserved throughout. The legacy DMARC research packet yielded ten source pages in the pre-deployment dry run. Live model verification uses the deployed backend credential.

The first production job (46316624590) inventoried 231 ideas and deferred all eight selected rows before activation. The model endpoint served successful requests. The runner had discarded the stage and validation error, so the exact per-row cause could not be recovered from the job log.
