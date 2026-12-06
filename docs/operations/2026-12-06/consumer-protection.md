# Consumer protection guide

The public `/guide/consumer-protection` route explains preparation and official counseling paths after product faults, skin reactions or a procedure-related adverse event. It supports `?tab=cosmetics` and `?tab=procedures`, keeps the platform role visible, and offers static evidence checklists with copy feedback and a selectable fallback. It does not collect complaints, medical records or photos, contact institutions, submit cases, or make eligibility decisions.

Existing catalog entry points, both detail dialogs, and the shared footer disclosure link to the guide. The existing `ChecklistClipboardButton` was extended with an evidence variant; its original three-question behavior is preserved. A single guide renderer reuses the two data sets instead of duplicating the entire interface. There is no new API, database migration, dependency, consent decision or AI activation.

## Factual corrections to the generated specification

The generated task proposed universal remaining-product and time-window conditions, a prescribed diagnostic phrase, and broad responsibility exclusions. Those statements were not treated as verified rules. The guide tells readers to confirm the actual seller's deadline, remaining-product requirements and documents, does not request fabricated medical causality, and never promises refund or treatment costs. It distinguishes the platform's actual informational role from a blanket exclusion of statutory liability.

The cosmetic and procedure paths are general information. Care comes before gathering dispute documents. KCA counseling/damage relief and medical mediation are not portrayed as mandatory consecutive procedures or guaranteed compensation. Readers are told to disclose parallel court/agency proceedings and confirm current eligibility.

## Official sources checked on 2026-12-06

- 1372 counseling information: https://www.ccn.go.kr/contents/view.ccn?gSiteCode=2&gMenuCode=3&nMenuCode=54
- Korea Consumer Agency damage-relief procedure: https://www.kca.go.kr/odr/pg/ma/pgProcssInfo.do
- Korea Medical Dispute Mediation and Arbitration Agency procedure: https://www.k-medi.or.kr/web/lay1/S1T155C243/contents.do

The official sites and detail pages returned HTTP 200 after the operator approved network access. The KCA and CCN main pages display 1372; the medical mediation site displays 1670-2545. The KCA procedure states that counseling comes before damage-relief applications, relief is a recommendation toward agreement rather than a court judgment, and other ongoing proceedings may affect eligibility. The medical mediation guidance describes agreement-based resolution and differing commencement conditions. These checks verify institutional information, not every seller's policies or a formal legal review. Use the central constants to maintain links and contacts.

## Validation

Type checking and the build passed. New and shared-component unit tests cover evidence copy success, tab changes, denied clipboard fallback and the visible non-exemption notice. Browser checks cover deep links, malformed topic fallback, keyboard tabs, copy success/failure, entry routes, external-link safety, 320/430/1280px layout and WCAG checks. Existing procedure and product demos were exercised. The first browser pass encountered a stopped local development DB; it was started with the guarded repository command and the affected cases passed on retry. No production database or real user records were used for tests.

The ign8t MCP server configuration was updated outside the repository with permissions 0600; other Codex settings were preserved. A fresh `npx -y @ign8t/mcp@latest` stdio connection completed get_project, get_documents(master_spec), and get_next_task in that order before production edits. Task fd47d519-8ae5-4cff-b251-3919eecdd239 was ready/not stale and set in_progress. Neither the credential nor personal MCP configuration is in this repository.

The operator clarified that refund help is for trouble/adverse reactions or problems with the product. The cosmetic path explicitly distinguishes product faults, wrong delivery and suspected quality issues from skin reactions; it does not make medical documents mandatory for a product fault without symptoms. Refund requests go to the actual seller; the guide does not offer an automatic refund.

After the refund-scope clarification, 31 focused unit tests and all four guide browser tests passed, including WCAG and mobile layouts. The production build passed. The earlier complete unit run passed 416 tests; one additional scope test was included in the focused rerun.
