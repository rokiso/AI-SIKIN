import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { memberPhotoPolicy as policy } from "../lib/privacy/member-photo-policy";

// Offline plan only: never loads env, connects to a database, or publishes terms.
const args = process.argv.slice(2);
if (args.length !== 2 || args[0] !== "--out" || !args[1])
  throw new Error("Usage: npm run photos:plan -- --out NEW_DIRECTORY");
const names = (await readdir("prisma/migrations", { withFileTypes: true }))
  .filter((item) => item.isDirectory())
  .map((item) => item.name)
  .sort();
const manifest = await Promise.all(
  names.map(async (name) => ({
    name,
    checksum: createHash("sha256")
      .update(await readFile(`prisma/migrations/${name}/migration.sql`))
      .digest("hex"),
  })),
);
const latest = manifest.at(-1);
if (manifest.length !== 22 || latest?.name !== "20261204000000_member_photo_consent")
  throw new Error("Re-review the release plan for this migration history");
const migration = await readFile(`prisma/migrations/${latest.name}/migration.sql`, "utf8");
const sql = `-- MIRUVIA member photo release: additive migration and new consent publication.
-- Run the entire file once in Neon main / neondb. Never run only a selection.
-- PHOTO_TEST_MODE must remain 1 until checked code is deployed.
DO $release_member_photos$
DECLARE
  manifest jsonb := $manifest$${JSON.stringify(manifest)}$manifest$::jsonb;
  migration_sql text := $migration$${migration}$migration$;
  policy_text text := $policy$${policy.content}$policy$;
  spec record;
  matched integer;
  before_counts jsonb;
  after_counts jsonb;
  before_consent text;
  after_consent text;
BEGIN
  PERFORM set_config('search_path','pg_catalog,public',true);
  PERFORM set_config('lock_timeout','5s',true);
  PERFORM set_config('statement_timeout','30s',true);
  PERFORM pg_advisory_xact_lock(hashtextextended('miruvia:member-photo-release:2026-12-04',0));
  IF EXISTS (SELECT 1 FROM public._prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL) THEN RAISE EXCEPTION 'Unfinished migration. Stop.'; END IF;
  IF (SELECT count(*) FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) NOT IN (21,22) THEN RAISE EXCEPTION 'Expected 21 or 22 completed migrations. Stop.'; END IF;
  SELECT md5(coalesce(jsonb_agg(to_jsonb(h)-'overseas_agreed' ORDER BY h.id)::text,'[]')) INTO before_consent FROM public.user_consent_histories h;
  SELECT jsonb_build_array((SELECT count(*) FROM public.users),(SELECT count(*) FROM public.products),(SELECT count(*) FROM public.daily_snapshots),(SELECT count(*) FROM public.snapshot_upload_sessions),(SELECT count(*) FROM public.image_upload_sessions),(SELECT count(*) FROM public.diagnostic_sessions),(SELECT count(*) FROM public.consultation_notes),(SELECT count(*) FROM public.skincare_routines),(SELECT count(*) FROM public.skincare_goals),(SELECT count(*) FROM public.photo_deletions)) INTO before_counts;
  FOR spec IN SELECT value->>'name' AS name,value->>'checksum' AS checksum FROM jsonb_array_elements(manifest) LOOP
    SELECT count(*) INTO matched FROM public._prisma_migrations WHERE migration_name=spec.name AND checksum=spec.checksum AND finished_at IS NOT NULL AND rolled_back_at IS NULL;
    IF matched=1 THEN CONTINUE; END IF;
    IF matched<>0 OR EXISTS (SELECT 1 FROM public._prisma_migrations WHERE migration_name=spec.name AND rolled_back_at IS NULL) THEN RAISE EXCEPTION 'Migration checksum/history mismatch: %',spec.name; END IF;
    IF spec.name<>'${latest.name}' THEN RAISE EXCEPTION 'Existing migration missing: %',spec.name; END IF;
    IF encode(sha256(convert_to(migration_sql,'UTF8')),'hex')<>spec.checksum THEN RAISE EXCEPTION 'New migration payload mismatch. Stop.'; END IF;
    EXECUTE migration_sql;
    INSERT INTO public._prisma_migrations(id,checksum,finished_at,migration_name,logs,rolled_back_at,started_at,applied_steps_count) VALUES(gen_random_uuid()::text,spec.checksum,CURRENT_TIMESTAMP,spec.name,NULL,NULL,CURRENT_TIMESTAMP,1);
  END LOOP;
  IF (SELECT count(*) FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL)<>22 THEN RAISE EXCEPTION 'Unexpected completed migration count. Stop.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE n.nspname='public' AND c.relname='user_consent_histories' AND a.attname='overseas_agreed' AND a.atttypid='boolean'::regtype AND a.attnotnull AND pg_get_expr(d.adbin,d.adrelid)='false') THEN RAISE EXCEPTION 'Separate consent column mismatch. Stop.'; END IF;
  SELECT md5(coalesce(jsonb_agg(to_jsonb(h)-'overseas_agreed' ORDER BY h.id)::text,'[]')) INTO after_consent FROM public.user_consent_histories h;
  SELECT jsonb_build_array((SELECT count(*) FROM public.users),(SELECT count(*) FROM public.products),(SELECT count(*) FROM public.daily_snapshots),(SELECT count(*) FROM public.snapshot_upload_sessions),(SELECT count(*) FROM public.image_upload_sessions),(SELECT count(*) FROM public.diagnostic_sessions),(SELECT count(*) FROM public.consultation_notes),(SELECT count(*) FROM public.skincare_routines),(SELECT count(*) FROM public.skincare_goals),(SELECT count(*) FROM public.photo_deletions)) INTO after_counts;
  IF before_counts IS DISTINCT FROM after_counts OR before_consent IS DISTINCT FROM after_consent THEN RAISE EXCEPTION 'Existing records or consent facts changed. Stop.'; END IF;
  INSERT INTO public.consent_terms_versions(id,consent_type,version,title,content_markdown,is_active,enacted_at) VALUES('${policy.id}','BIOMETRIC_FACE_DATA','${policy.version}','${policy.title}',policy_text,false,CURRENT_TIMESTAMP) ON CONFLICT DO NOTHING;
  IF NOT EXISTS (SELECT 1 FROM public.consent_terms_versions WHERE id='${policy.id}' AND consent_type='BIOMETRIC_FACE_DATA' AND version='${policy.version}' AND title='${policy.title}' AND content_markdown=policy_text AND enacted_at<=CURRENT_TIMESTAMP) THEN RAISE EXCEPTION 'Policy version collision or future enactment. Do not overwrite published terms.'; END IF;
  UPDATE public.consent_terms_versions SET is_active=false WHERE consent_type='BIOMETRIC_FACE_DATA' AND is_active=true AND id<>'${policy.id}';
  UPDATE public.consent_terms_versions SET is_active=true WHERE id='${policy.id}';
  RAISE NOTICE 'Complete: 22 matching migrations; existing records/consent facts preserved; new member photo consent published.';
END $release_member_photos$;
SELECT count(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) AS completed_migrations,count(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL) AS unfinished_migrations FROM public._prisma_migrations;
SELECT version,title,is_active FROM public.consent_terms_versions WHERE id='${policy.id}';
`;
const readme = `# Member photo release plan

This is a prepared plan, not evidence of production application. Operator: ${policy.operator}; contact: ${policy.email}. Scope: logged-in member records only, no external AI. Retention: until user-selected deletion or completed account withdrawal. Photo storage: AWS S3 Sydney. Current processing region observed in Vercel response: iad1 (US). Neon project region: Singapore, as confirmed in the operator's project screen. Review the exact published copy in consent.md before applying.

1. Keep Production PHOTO_TEST_MODE=1. Apply all of apply-main.sql in Neon main/neondb. It requires matching 21/22 migration hashes, has an additive false-by-default consent field, and checks existing row counts and consent facts. The entire DO block rolls back on mismatch. Never reset the database or rewrite an applied migration.
2. Confirm 22 completed, 0 unfinished, and the active policy version ${policy.version}. This publication does not consent on behalf of any member. Existing consent is not retroactively converted to overseas consent.
3. Deploy the verified code. Set PHOTO_TEST_MODE=0 and ACCOUNT_DELETION_ENABLED=1 in Production. Keep DIAGNOSTIC_PHOTOS_ENABLED=0, SNAPSHOT_AI_ENABLED=0, and all operational healthcheck tokens unset. Redeploy. Do not publish this release with diagnostic or external AI photo processing enabled.
4. Verify member photo entry is available only after login, the two consent checkboxes start clear, guest diagnostic photo collection stays disabled, public terms are exact, and user-specific photo endpoints are private/no-store. Use synthetic fixtures for verification; do not upload a real user's face as a test.
5. On release failure set PHOTO_TEST_MODE=1 and redeploy; preserve photos, consent facts and deletion tombstones. Never undo this migration by dropping the consent field. A still-valid upload link can remain usable until expiry, so deletion and account withdrawal must report the wait and retain safe retry state.

Storage PUT/GET/permanent deletion were separately verified on the live bucket. CORS live preflight allows https://miruvia.vercel.app and rejects an unrelated origin. Local automated verification is recorded separately and must not be described as a real member production upload.
`;
await mkdir(args[1], { mode: 0o700 });
for (const [name, data] of Object.entries({
  "apply-main.sql": sql,
  "consent.md": `# ${policy.title}\n\nVersion: ${policy.version}\n\n${policy.content}\n`,
  "migration-manifest.json": JSON.stringify(manifest, null, 2) + "\n",
  "README.md": readme,
}))
  await writeFile(`${args[1]}/${name}`, data, { flag: "wx", mode: 0o600 });
console.log("Prepared offline member photo release plan. No production settings or data changed.");
