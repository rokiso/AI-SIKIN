# Verification and remaining rollout steps

Status as of 2026-12-05: production migration 22 was confirmed by operator screenshots: completed_migrations=22, unfinished_migrations=0; member-photos-2026-12-04-v1 is active. Member photo opening is pending. PHOTO_TEST_MODE must remain 1 until verified code deployment is complete. The operator supplied a screenshot of an authenticated public member page after configuring Google OAuth and publishing its audience. This confirms the displayed authenticated state; a complete new production photo record and deletion remain unverified.

Local checks completed: 406 unit tests; 260 database tests; 26 final snapshot database tests after the consent-priority change; 2 member-photo browser journeys at 320px and 1280px including explicit consent, withdrawal, owner isolation and deletion retry; 4 core OAuth/diagnostic journeys; repaired legacy camera regression; 10 final focused unit tests. Build, typecheck, lint and formatting checks passed. Tests use synthetic images and isolated provider fixtures; they are not evidence of production member uploads.

The SQL was rehearsed in a disposable local database with five successful checks recorded in sql-rehearsal.json. Production application was separately confirmed by the operator screenshots described above; this is not direct workspace database access.
