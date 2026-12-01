-- MIRUVIA release 2026-12-01. Verify main + NEW backup branch before running.
-- Rehearsed in isolated local databases. No product/user data or settings are changed.
DO $release_1201$
DECLARE
  plan jsonb := $payload$[
{"name":"20261110000000_init_core_schema","checksum":"556cad85b1fe4663c1caca601fdd55305ad34f987a78d319866c0fab4d3d4aee"},
{"name":"20261110000100_report_ingredients","checksum":"ee2e32055fea76f62f3b7b1aded0ba68c6651154f476d75847331949d4edfab2"},
{"name":"20261112000000_oauth_attempts","checksum":"b2ef9e407ab64ce01799495a781e20bf50746f1f474b7fb470b4ef9f424e41d4"},
{"name":"20261112000100_oauth_request_limits","checksum":"1b4364f57544c8bef413cb7b8bd58b29ab534b8a0cb1110ecefd86ced3b9489a"},
{"name":"20261115000000_snapshot_recording","checksum":"4a01d961023af50092e641814f724af4480bd97223cb0f2a4c8b44d67fba6799"},
{"name":"20261115010000_product_curation","checksum":"1bf8ef3d5bee41fb358396e561b23b0694492428e1b4f52440c617299e99ee81"},
{"name":"20261118000000_ai_inference_audit","checksum":"4b2c537e0bf8df82e3dda18606bcd5526993b42b0a5e42f225bb1fc900380ee1"},
{"name":"20261118000000_biometric_consent_versions","checksum":"9dc32b66e3eb149f4d0e3a15cf14f9aeb4a871116545e96dab629ef6601c9c81"},
{"name":"20261118010000_procedure_guides","checksum":"9fcfbddbab07a2ca522bf6c26884d76c03157a190633aab4a0d05e8553def06f"},
{"name":"20261119000000_account_deletion_audit","checksum":"aa909d1e43a6f1f5bad2994c7d346ce895edfaec0a4cdff75c8ce5f17d9e9bdb"},
{"name":"20261119010000_ingredient_caution_rules","checksum":"02acdbde9a790e2603a6f9cfe13c96a003b1afa318043dbe333d558824591e67"},
{"name":"20261119020000_procedure_safety_guides","checksum":"658b147aa5deeb4b5680c3e62578da8e2014b358cf0881f5354977bb68cc5f1c"},
{"name":"20261119030000_rf_microneedling_risk_note","checksum":"39dc41b7d6f416f1ce28d2d1c44775735c91cb97a826ca385c710179dd1eb6a7"},
{"name":"20261124000000_diagnostic_fallback","checksum":"44421554db61cb48a8fc1ccc170f9a9e987643bc14d60218bb5f2c7456e44816"},
{"name":"20261124000000_snapshot_milestones","checksum":"ae3fcfbdfd63695bc73f45761fd9f44f2b0061a325393275e16561524419036a"},
{"name":"20261124010000_affiliate_link_health","checksum":"bc2a8a969c56c5bbcfa9ecf58e605766a387ec80ed1589a12abab5a7b9ce5d35"},
{"name":"20261130000000_skincare_routine","checksum":"c35af72d92d7c79cac0e75d9cce56723e6e2d34a7c8ea8363f8c5a1627d330ba","sql":"CREATE TABLE \"skincare_routines\" (\n  \"user_id\" TEXT NOT NULL,\n  \"plan\" JSONB NOT NULL,\n  \"revision\" INTEGER NOT NULL DEFAULT 0 CHECK (\"revision\" >= 0),\n  \"updated_at\" TIMESTAMPTZ NOT NULL,\n  CONSTRAINT \"skincare_routines_pkey\" PRIMARY KEY (\"user_id\"),\n  CONSTRAINT \"skincare_routines_user_id_fkey\" FOREIGN KEY (\"user_id\") REFERENCES \"users\"(\"id\") ON DELETE CASCADE ON UPDATE CASCADE\n);\nCREATE TABLE \"skincare_routine_days\" (\n  \"user_id\" TEXT NOT NULL,\n  \"record_date\" DATE NOT NULL,\n  \"am_used\" JSONB NOT NULL,\n  \"pm_used\" JSONB NOT NULL,\n  \"note\" TEXT NOT NULL DEFAULT '',\n  \"updated_at\" TIMESTAMPTZ NOT NULL,\n  CONSTRAINT \"skincare_routine_days_pkey\" PRIMARY KEY (\"user_id\", \"record_date\"),\n  CONSTRAINT \"skincare_routine_days_user_id_fkey\" FOREIGN KEY (\"user_id\") REFERENCES \"skincare_routines\"(\"user_id\") ON DELETE CASCADE ON UPDATE CASCADE\n);\n"},
{"name":"20261201000000_product_comparison","checksum":"69cf5921c4c216abe2bdd842d63ec647d3daa44347734f1f2aefb969357be999","sql":"ALTER TABLE \"products\" ADD COLUMN \"comparison_facts\" JSONB;\n"},
{"name":"20261201010000_consultation_note","checksum":"579050da9c7c6be4badd82dd79666ba97dfa3847373d79ce84f24931bd7f07fe","sql":"-- One private note per account; no public or shareable identifier.\nCREATE TABLE \"consultation_notes\" (\n  \"user_id\" TEXT NOT NULL,\n  \"content\" JSONB,\n  \"revision\" INTEGER NOT NULL DEFAULT 0,\n  \"updated_at\" TIMESTAMPTZ NOT NULL,\n  CONSTRAINT \"consultation_notes_pkey\" PRIMARY KEY (\"user_id\"),\n  CONSTRAINT \"consultation_notes_user_id_fkey\" FOREIGN KEY (\"user_id\") REFERENCES \"users\"(\"id\") ON DELETE CASCADE ON UPDATE CASCADE\n);\n"}
]$payload$::jsonb;
  spec record;
  completed integer;
  started timestamptz;
  users_before bigint;
  products_before bigint;
BEGIN
  PERFORM set_config('lock_timeout','10s',true);
  PERFORM set_config('statement_timeout','60s',true);
  PERFORM set_config('search_path','public,pg_catalog',true);
  PERFORM pg_advisory_xact_lock(72707369);
  IF to_regclass('public._prisma_migrations') IS NULL THEN
    RAISE EXCEPTION 'Migration history missing. Stop.';
  END IF;
  IF EXISTS (SELECT 1 FROM public._prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL) THEN
    RAISE EXCEPTION 'Unresolved migration. Stop.';
  END IF;
  SELECT count(*) INTO completed FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;
  IF completed NOT IN (16,19) THEN RAISE EXCEPTION 'Expected 16 or 19 completed migrations, found %',completed; END IF;
  FOR spec IN SELECT value->>'name' AS name,value->>'checksum' AS checksum FROM jsonb_array_elements(plan) WITH ORDINALITY WHERE ordinality<=completed LOOP
    IF (SELECT count(*) FROM public._prisma_migrations WHERE migration_name=spec.name AND checksum=spec.checksum AND finished_at IS NOT NULL AND rolled_back_at IS NULL)<>1 THEN
      RAISE EXCEPTION 'Missing, changed or duplicated migration: %',spec.name;
    END IF;
  END LOOP;
  SELECT count(*) INTO users_before FROM public.users;
  SELECT count(*) INTO products_before FROM public.products;
  IF completed=16 THEN
    IF to_regclass('public.skincare_routines') IS NOT NULL OR to_regclass('public.skincare_routine_days') IS NOT NULL OR to_regclass('public.consultation_notes') IS NOT NULL
      OR EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='comparison_facts') THEN
      RAISE EXCEPTION 'Unrecorded new structure already exists. Stop.';
    END IF;
    FOR spec IN SELECT value->>'name' AS name,value->>'checksum' AS checksum,value->>'sql' AS sql FROM jsonb_array_elements(plan) WITH ORDINALITY WHERE ordinality>16 ORDER BY ordinality LOOP
      IF encode(sha256(convert_to(spec.sql,'UTF8')),'hex')<>spec.checksum THEN RAISE EXCEPTION 'SQL payload checksum mismatch: %',spec.name; END IF;
      started:=clock_timestamp();
      EXECUTE spec.sql;
      INSERT INTO public._prisma_migrations(id,checksum,finished_at,migration_name,logs,rolled_back_at,started_at,applied_steps_count)
      VALUES(gen_random_uuid()::text,spec.checksum,clock_timestamp(),spec.name,NULL,NULL,started,1);
    END LOOP;
  END IF;
  FOR spec IN SELECT value->>'name' AS name,value->>'checksum' AS checksum FROM jsonb_array_elements(plan) LOOP
    IF (SELECT count(*) FROM public._prisma_migrations WHERE migration_name=spec.name AND checksum=spec.checksum AND finished_at IS NOT NULL AND rolled_back_at IS NULL)<>1 THEN RAISE EXCEPTION 'Final migration mismatch: %',spec.name; END IF;
  END LOOP;
  IF to_regclass('public.skincare_routines') IS NULL OR to_regclass('public.skincare_routine_days') IS NULL OR to_regclass('public.consultation_notes') IS NULL
    OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='comparison_facts' AND data_type='jsonb') THEN
    RAISE EXCEPTION 'Required structure missing. Stop.';
  END IF;
  IF (SELECT count(*) FROM public.users)<>users_before OR (SELECT count(*) FROM public.products)<>products_before THEN RAISE EXCEPTION 'Existing row counts changed. Stop.'; END IF;
  RAISE NOTICE 'Complete: 19 matching migrations. Existing users/products and settings preserved.';
END $release_1201$;
SELECT migration_name,finished_at,rolled_back_at FROM public._prisma_migrations ORDER BY started_at,migration_name;
