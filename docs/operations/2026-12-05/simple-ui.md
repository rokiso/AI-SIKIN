# Simpler core screens

The core screens placed repeated explanations and secondary controls ahead of their main tasks. This change puts the main action first and groups secondary navigation and detail into native disclosures, using the existing green brand and UI tokens.

| Area | Result |
| --- | --- |
| Home | One questionnaire start action, three daily-management shortcuts, remaining guides under a disclosure. Returning members can expand stored ingredients and indicators. |
| Diagnostic entry | The available questionnaire comes first. Local photo testing is a separate disclosure while diagnostic photo processing remains disabled. |
| Daily record | Today's action precedes management links. Guest entry explains login rather than presenting an unrelated empty analysis report. |
| My page | History first, a single list of management destinations, and account actions under Account management. |
| Products | Search and categories first; sample status remains visible. Skin criteria and advanced filters disclose on demand. Comparison opens when selected and stays open while removing selections. |
| Routine, goals, consultation | Storage mode remains visible; lengthy storage explanations disclose on demand. Existing forms, drafts, save behavior and ownership remain intact. |
| Review and shared layout | Shorter functional titles, quieter secondary buttons, one active tab treatment, and expandable secondary guidance. |

The existing 20 public routes remain. No database, API, credentials, deployment environment or release flags changed. The server authorization, consent, deletion queue and external AI gates were not changed. Core medical-purpose notices remain visible; the full pre-diagnostic/result and cosmetic/procedure notices stay uncollapsed at their relevant decision points. The shared footer keeps the non-medical purpose visible and puts repeated detail behind an explicit disclosure.

Verification uses the existing repository tooling, synthetic local fixtures and both anonymous and member states. Screens were inspected at 320px. Local route smoke coverage includes all 20 public routes, with HTTP 200 and no horizontal overflow. Browser checks cover 320px/1280px access, keyboard navigation, collapsed-menu discoverability, search/filter/comparison, history ownership and error recovery, account erasure, local preview, routines, goals and notes. Final command outcomes and production observation are recorded in the task completion note and `/workspace/simple-ui-2026-12-05` artifacts.

Validated commands: `npm test` (412 passed), `npm run typecheck`, `npm run lint`, `npm run format:check`, changed-file Prettier checks and `npm run build` passed. The targeted browser coverage completed 35 core-screen cases, two product-demo cases, 39 secondary-screen cases and two member-photo journeys. Two accessible-name mismatches were fixed; the touch-target checker was updated to ignore controls in closed disclosures using browser visibility, and the affected checks then passed. All 20 route smoke checks passed at 320px. Production observation is recorded separately after deployment.
