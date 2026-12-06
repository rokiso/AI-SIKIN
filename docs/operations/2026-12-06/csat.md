# Fourteen-day member satisfaction survey

Task: `38525df9-9710-4aa7-ac79-0ede8d8e753f`.

The home and mypage screens check a signed-in member's eligibility in the background. A quiet, optional survey appears after 1.5 seconds, waiting while another native dialog is open. It collects one 1–5 rating, an optional helpful area, and up to 100 characters of feedback. There is no survey for guests, no external notification, no new standalone page, and no AI inference or feature activation.

The API uses the live server session, rejects caller ownership selectors, validates strict Zod payloads, checks same-origin mutations and limits JSON size. Both reads and writes use private/no-store responses. The first report is found through `DiagnosticReport.session.userId` and a completed session, ordered by report creation time and ID. Exactly 336 elapsed hours, measured on the server, are required for every new action. A survey read writes nothing. Different members cannot submit against one another's reports or bypass the gate using a later report.

## Deliberate resolutions of spec inconsistencies

- Report creation, rather than session start time, is the completion clock. The actual schema has no direct `DiagnosticReport.userId`; ownership comes from its session.
- UI, API and storage share the 100-character scope requirement, rather than the conflicting 200-character API example.
- The title and feedback categories ask about usefulness. They do not imply proven skin improvement, AI analysis, diagnosis accuracy or a purchased product/procedure.
- One unique survey per member is stronger than the proposed report-pair uniqueness. Completed/permanent choices remain terminal even if the first report is deleted and another report later exists. There is deliberately no report FK that would erase the terminal choice.
- A small action-receipt table is necessary for durable idempotency across multiple temporary deferrals: the same old key cannot extend a later deferral, and changed content with the same key is rejected. Only digests and the original status/time are duplicated, never free-text feedback or raw keys. Owner-scoped transaction locks serialize concurrent actions.
- A temporary dismissal suppresses eligibility for exactly 24 hours. Permanent dismissal and completion are terminal. Network failures preserve the form and original retry key; closing without saving is explicitly described as local and may reappear later. Completion is acknowledged only after persistence, not optimistically claimed.
- Account deletion cascades through surveys and receipts. The survey explains purpose, voluntary participation and retention, and asks users not to enter contact or medical information. No admin raw-feedback or statistics endpoint was added.

## Release boundary

`CSAT_ENABLED` defaults off in production and is server-only. It must remain off until `20261206000000_csat_surveys` is applied to the actual target database. Disabled pages do not mount the survey or query its new tables; direct member API requests return a clear 503, anonymous requests remain 401. Other existing features continue to work.

The current workspace has a guarded local DB, but no production DB credentials or Vercel management connector. No production migration or setting change has been performed. Do not connect the development migration script to production: it intentionally refuses nonlocal URLs.

The reviewed [release SQL](csat-release.sql) applies only the new additive migration to an exact 22-migration baseline and records the repository checksum. It also accepts an already-completed 23-migration release, rejects unfinished/mismatched/untracked structures, verifies constraints/owner uniqueness and preserves existing user/report/snapshot/product/routine counts within a single transaction. It does not update/delete existing application records. [Rehearsal results](csat-migration-rehearsal.json) cover first application, repeat and rejected altered history in a newly created isolated local database, which was removed after testing.

To activate: select the intended Neon main branch with a current backup, run this SQL, confirm 23 completed migrations / 0 unfinished and the two CSAT tables, then set Vercel Production `CSAT_ENABLED=1` and redeploy. Do not change the paused AI settings. Verify guest denial and one synthetic/authorized eligible member's behavior; do not modify real report timestamps to force eligibility. An eligible member is naturally required to see the survey.

## Verification

- `npm run db:migrate`: local additive migration applied.
- `npm run typecheck`, `npm run lint`, `npm run build`: passed.
- `npm test`: 420 passed, including validation, save failure/retry, stable keys, duplicate prevention and focus restoration.
- `npm run test:db`: 268 passed, including exact time boundaries, ownership/live-session/CSRF rejection, malformed payloads, concurrent replay, terminal choices, old retry replay, DB constraints and user-deletion cascades.
- Existing dashboard and mypage browser checks: 14 passed. Initial new survey browser check identified native Shift+Tab wrapping behavior; an explicit boundary handler was added. The 320px rating gaps were also reduced to preserve 44px targets.
- `npx playwright test tests/csat.spec.ts --project=stored-photo --workers=1`: 5 passed. Covers real persisted submission, 320/375/1280px layouts, WCAG 2.2 AA scans, 44px targets, keyboard wrapping, reduced motion, permanent dismissal, Escape/24-hour deferral and failed-write retry. Screenshots were inspected at 320px and 1280px. The local browser suite uses Next.js canonical localhost origin, as the existing mutation suites do; strict same-origin protection was preserved.
- Production activation: pending operator DB application and setting.
