-- MIRUVIA 2026-12-03. Select main; create a NEW data+schema backup first.
-- v2: PG18 NOT NULL catalog entries are checked via column attnotnull, not twice.
DO $release_1203$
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
{"name":"20261130000000_skincare_routine","checksum":"c35af72d92d7c79cac0e75d9cce56723e6e2d34a7c8ea8363f8c5a1627d330ba"},
{"name":"20261201000000_product_comparison","checksum":"69cf5921c4c216abe2bdd842d63ec647d3daa44347734f1f2aefb969357be999"},
{"name":"20261201010000_consultation_note","checksum":"579050da9c7c6be4badd82dd79666ba97dfa3847373d79ce84f24931bd7f07fe"},
{"name":"20261203000000_skincare_goals","checksum":"0c3ea30d6566602a7e3ea6a41d6489145f9174be96fd7e6e05af3e91f7079766","sql":"-- One owner-scoped document; no copy of routine/photo records or achievement scores.\nCREATE TABLE \"skincare_goals\" (\n  \"user_id\" TEXT NOT NULL,\n  \"goals\" JSONB NOT NULL DEFAULT '[]',\n  \"revision\" INTEGER NOT NULL DEFAULT 0,\n  \"updated_at\" TIMESTAMPTZ NOT NULL,\n  CONSTRAINT \"skincare_goals_pkey\" PRIMARY KEY (\"user_id\"),\n  CONSTRAINT \"skincare_goals_user_id_fkey\" FOREIGN KEY (\"user_id\") REFERENCES \"users\"(\"id\") ON DELETE CASCADE ON UPDATE CASCADE,\n  CONSTRAINT \"skincare_goals_document_limit\" CHECK (jsonb_typeof(\"goals\") = 'array' AND jsonb_array_length(\"goals\") <= 3),\n  CONSTRAINT \"skincare_goals_revision_nonnegative\" CHECK (\"revision\" >= 0)\n);\n"},
{"name":"20261203010000_photo_privacy","checksum":"cb7dc4e1b3f73981c714cbee77b792dbb4966ab99d849ecd42d34d6ec1c29749","sql":"CREATE TABLE \"photo_deletions\" (\n  \"id\" TEXT PRIMARY KEY,\n  \"user_id\" TEXT NOT NULL REFERENCES \"users\"(\"id\") ON DELETE CASCADE ON UPDATE CASCADE,\n  \"kind\" TEXT NOT NULL CHECK (\"kind\" IN ('SNAPSHOT','DIAGNOSTIC_UPLOAD','SNAPSHOT_UPLOAD')),\n  \"target_id\" TEXT NOT NULL,\n  \"s3_key\" TEXT NOT NULL UNIQUE,\n  \"scope\" TEXT NOT NULL CHECK (\"scope\" IN ('PHOTO_ONLY','PHOTO_AND_RECORD')),\n  \"created_at\" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,\n  \"completed_at\" TIMESTAMPTZ\n);\nCREATE INDEX \"photo_deletions_user_id_created_at_idx\" ON \"photo_deletions\"(\"user_id\",\"created_at\");\n"}
]$payload$::jsonb;
  expected_shape jsonb := $shape${"skincare_goals":{"columns":[["user_id","text",true,null],["goals","jsonb",true,"'[]'::jsonb"],["revision","integer",true,"0"],["updated_at","timestamp with time zone",true,null]],"indexes":[[true,true,"CREATE UNIQUE INDEX skincare_goals_pkey ON public.skincare_goals USING btree (user_id)"]],"constraints":[["c",true,"CHECK (((jsonb_typeof(goals) = 'array'::text) AND (jsonb_array_length(goals) <= 3)))"],["c",true,"CHECK ((revision >= 0))"],["f",true,"FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE CASCADE"],["p",true,"PRIMARY KEY (user_id)"]]},"photo_deletions":{"columns":[["id","text",true,null],["user_id","text",true,null],["kind","text",true,null],["target_id","text",true,null],["s3_key","text",true,null],["scope","text",true,null],["created_at","timestamp with time zone",true,"CURRENT_TIMESTAMP"],["completed_at","timestamp with time zone",false,null]],"indexes":[[false,true,"CREATE INDEX photo_deletions_user_id_created_at_idx ON public.photo_deletions USING btree (user_id, created_at)"],[true,true,"CREATE UNIQUE INDEX photo_deletions_pkey ON public.photo_deletions USING btree (id)"],[true,true,"CREATE UNIQUE INDEX photo_deletions_s3_key_key ON public.photo_deletions USING btree (s3_key)"]],"constraints":[["c",true,"CHECK ((kind = ANY (ARRAY['SNAPSHOT'::text, 'DIAGNOSTIC_UPLOAD'::text, 'SNAPSHOT_UPLOAD'::text])))"],["c",true,"CHECK ((scope = ANY (ARRAY['PHOTO_ONLY'::text, 'PHOTO_AND_RECORD'::text])))"],["f",true,"FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE CASCADE"],["p",true,"PRIMARY KEY (id)"],["u",true,"UNIQUE (s3_key)"]]}}$shape$::jsonb;
  actual_shape jsonb; spec record; completed integer; started timestamptz;
  counts_before jsonb; counts_after jsonb;
BEGIN
  PERFORM set_config('lock_timeout','10s',true);
  PERFORM set_config('statement_timeout','60s',true);
  PERFORM set_config('search_path','public,pg_catalog',true);
  PERFORM pg_advisory_xact_lock(72707369);
  IF to_regclass('public._prisma_migrations') IS NULL THEN RAISE EXCEPTION 'Migration history missing. Stop.'; END IF;
  IF EXISTS (SELECT 1 FROM public._prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL) THEN RAISE EXCEPTION 'Unresolved migration. Stop.'; END IF;
  SELECT count(*) INTO completed FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;
  IF completed NOT IN (19,21) THEN RAISE EXCEPTION 'Expected 19 or 21 completed migrations, found %. Stop.',completed; END IF;
  FOR spec IN SELECT value->>'name' AS name,value->>'checksum' AS checksum FROM jsonb_array_elements(plan) WITH ORDINALITY WHERE ordinality<=completed LOOP
    IF (SELECT count(*) FROM public._prisma_migrations WHERE migration_name=spec.name AND checksum=spec.checksum AND finished_at IS NOT NULL AND rolled_back_at IS NULL)<>1 THEN RAISE EXCEPTION 'Changed/missing/duplicated migration: %',spec.name; END IF;
  END LOOP;
  SELECT jsonb_build_array((SELECT count(*) FROM public.users),(SELECT count(*) FROM public.products),(SELECT count(*) FROM public.daily_snapshots),(SELECT count(*) FROM public.skincare_routines),(SELECT count(*) FROM public.skincare_routine_days),(SELECT count(*) FROM public.consultation_notes)) INTO counts_before;
  IF completed=19 THEN
    IF to_regclass('public.skincare_goals') IS NOT NULL OR to_regclass('public.photo_deletions') IS NOT NULL THEN RAISE EXCEPTION 'Unrecorded new structure already exists. Stop.'; END IF;
    FOR spec IN SELECT value->>'name' AS name,value->>'checksum' AS checksum,value->>'sql' AS sql FROM jsonb_array_elements(plan) WITH ORDINALITY WHERE ordinality>19 ORDER BY ordinality LOOP
      IF encode(sha256(convert_to(spec.sql,'UTF8')),'hex')<>spec.checksum THEN RAISE EXCEPTION 'SQL payload checksum mismatch: %',spec.name; END IF;
      started:=clock_timestamp(); EXECUTE spec.sql;
      INSERT INTO public._prisma_migrations(id,checksum,finished_at,migration_name,logs,rolled_back_at,started_at,applied_steps_count) VALUES(gen_random_uuid()::text,spec.checksum,clock_timestamp(),spec.name,NULL,NULL,started,1);
    END LOOP;
  END IF;
  FOR spec IN SELECT value->>'name' AS name,value->>'checksum' AS checksum FROM jsonb_array_elements(plan) LOOP
    IF (SELECT count(*) FROM public._prisma_migrations WHERE migration_name=spec.name AND checksum=spec.checksum AND finished_at IS NOT NULL AND rolled_back_at IS NULL)<>1 THEN RAISE EXCEPTION 'Final migration mismatch: %',spec.name; END IF;
  END LOOP;
  SELECT jsonb_object_agg(t, jsonb_build_object(
 'columns',(SELECT jsonb_agg(jsonb_build_array(a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,pg_get_expr(d.adbin,d.adrelid)) ORDER BY a.attnum) FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid=to_regclass('public.'||t) AND a.attnum>0 AND NOT a.attisdropped),
 'constraints',(SELECT jsonb_agg(jsonb_build_array(c.contype,c.convalidated,pg_get_constraintdef(c.oid)) ORDER BY c.contype,pg_get_constraintdef(c.oid)) FROM pg_constraint c WHERE c.conrelid=to_regclass('public.'||t) AND c.contype<>'n'),
 'indexes',(SELECT jsonb_agg(jsonb_build_array(i.indisunique,i.indisvalid,pg_get_indexdef(i.indexrelid)) ORDER BY pg_get_indexdef(i.indexrelid)) FROM pg_index i WHERE i.indrelid=to_regclass('public.'||t))
 )) INTO actual_shape FROM unnest(ARRAY['skincare_goals','photo_deletions']) AS tables(t);
  IF actual_shape IS DISTINCT FROM expected_shape THEN RAISE EXCEPTION 'New table shape/index/constraint mismatch. Stop.'; END IF;
  SELECT jsonb_build_array((SELECT count(*) FROM public.users),(SELECT count(*) FROM public.products),(SELECT count(*) FROM public.daily_snapshots),(SELECT count(*) FROM public.skincare_routines),(SELECT count(*) FROM public.skincare_routine_days),(SELECT count(*) FROM public.consultation_notes)) INTO counts_after;
  IF counts_before IS DISTINCT FROM counts_after THEN RAISE EXCEPTION 'Existing row counts changed. Stop and review.'; END IF;
  RAISE NOTICE 'Complete: 21 matching migrations. Existing records/settings preserved.';
END $release_1203$;
SELECT count(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) AS completed_migrations,count(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL) AS unfinished_migrations FROM public._prisma_migrations;
SELECT migration_name,finished_at,rolled_back_at FROM public._prisma_migrations ORDER BY started_at,migration_name;
