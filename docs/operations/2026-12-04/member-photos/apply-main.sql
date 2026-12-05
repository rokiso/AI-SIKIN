-- MIRUVIA member photo release: additive migration and new consent publication.
-- Run the entire file once in Neon main / neondb. Never run only a selection.
-- PHOTO_TEST_MODE must remain 1 until checked code is deployed.
DO $release_member_photos$
DECLARE
  manifest jsonb := $manifest$[{"name":"20261110000000_init_core_schema","checksum":"556cad85b1fe4663c1caca601fdd55305ad34f987a78d319866c0fab4d3d4aee"},{"name":"20261110000100_report_ingredients","checksum":"ee2e32055fea76f62f3b7b1aded0ba68c6651154f476d75847331949d4edfab2"},{"name":"20261112000000_oauth_attempts","checksum":"b2ef9e407ab64ce01799495a781e20bf50746f1f474b7fb470b4ef9f424e41d4"},{"name":"20261112000100_oauth_request_limits","checksum":"1b4364f57544c8bef413cb7b8bd58b29ab534b8a0cb1110ecefd86ced3b9489a"},{"name":"20261115000000_snapshot_recording","checksum":"4a01d961023af50092e641814f724af4480bd97223cb0f2a4c8b44d67fba6799"},{"name":"20261115010000_product_curation","checksum":"1bf8ef3d5bee41fb358396e561b23b0694492428e1b4f52440c617299e99ee81"},{"name":"20261118000000_ai_inference_audit","checksum":"4b2c537e0bf8df82e3dda18606bcd5526993b42b0a5e42f225bb1fc900380ee1"},{"name":"20261118000000_biometric_consent_versions","checksum":"9dc32b66e3eb149f4d0e3a15cf14f9aeb4a871116545e96dab629ef6601c9c81"},{"name":"20261118010000_procedure_guides","checksum":"9fcfbddbab07a2ca522bf6c26884d76c03157a190633aab4a0d05e8553def06f"},{"name":"20261119000000_account_deletion_audit","checksum":"aa909d1e43a6f1f5bad2994c7d346ce895edfaec0a4cdff75c8ce5f17d9e9bdb"},{"name":"20261119010000_ingredient_caution_rules","checksum":"02acdbde9a790e2603a6f9cfe13c96a003b1afa318043dbe333d558824591e67"},{"name":"20261119020000_procedure_safety_guides","checksum":"658b147aa5deeb4b5680c3e62578da8e2014b358cf0881f5354977bb68cc5f1c"},{"name":"20261119030000_rf_microneedling_risk_note","checksum":"39dc41b7d6f416f1ce28d2d1c44775735c91cb97a826ca385c710179dd1eb6a7"},{"name":"20261124000000_diagnostic_fallback","checksum":"44421554db61cb48a8fc1ccc170f9a9e987643bc14d60218bb5f2c7456e44816"},{"name":"20261124000000_snapshot_milestones","checksum":"ae3fcfbdfd63695bc73f45761fd9f44f2b0061a325393275e16561524419036a"},{"name":"20261124010000_affiliate_link_health","checksum":"bc2a8a969c56c5bbcfa9ecf58e605766a387ec80ed1589a12abab5a7b9ce5d35"},{"name":"20261130000000_skincare_routine","checksum":"c35af72d92d7c79cac0e75d9cce56723e6e2d34a7c8ea8363f8c5a1627d330ba"},{"name":"20261201000000_product_comparison","checksum":"69cf5921c4c216abe2bdd842d63ec647d3daa44347734f1f2aefb969357be999"},{"name":"20261201010000_consultation_note","checksum":"579050da9c7c6be4badd82dd79666ba97dfa3847373d79ce84f24931bd7f07fe"},{"name":"20261203000000_skincare_goals","checksum":"0c3ea30d6566602a7e3ea6a41d6489145f9174be96fd7e6e05af3e91f7079766"},{"name":"20261203010000_photo_privacy","checksum":"cb7dc4e1b3f73981c714cbee77b792dbb4966ab99d849ecd42d34d6ec1c29749"},{"name":"20261204000000_member_photo_consent","checksum":"05436ce7ed9c10911a9fead12ac391597a27c325da4649940519c9dc0b329022"}]$manifest$::jsonb;
  migration_sql text := $migration$-- Add a separate immutable decision; existing consent never implies overseas consent.
ALTER TABLE user_consent_histories
  ADD COLUMN overseas_agreed BOOLEAN NOT NULL DEFAULT FALSE;
$migration$;
  policy_text text := $policy$운영자와 문의
MIRUVIA 운영자: 김시형
사진·개인정보 관련 문의: tlgud419@naver.com

이번에 여는 기능
로그인한 회원이 직접 선택하거나 촬영한 피부 사진을 날짜별로 저장하고, 본인 기록을 열람·삭제하는 기능입니다. 사진만으로 피부 상태·질환·개선 여부를 판단하지 않습니다. 이 기능의 사진은 외부 AI로 전송하거나 분석하지 않습니다. 비회원 사진 저장과 진단용 사진 분석은 이번 개방에 포함하지 않습니다.

수집 항목과 목적
본인이 선택한 사진(얼굴이 포함될 수 있음), 기록 날짜, 계정과 사진을 연결하는 식별정보를 회원 사진 기록의 저장·본인 조회·삭제에 사용합니다. 전송 전에 브라우저에서 사진 크기 등을 조정할 수 있습니다. 사진에서 주민등록번호나 신원 식별용 얼굴 특징값을 추출하지 않습니다.
동의 버전·동의/철회 여부·처리 시각·브라우저 정보는 동의 확인과 처리 이력 관리에 사용합니다. 요청 IP는 서버에서 신뢰할 수 있도록 설정하고 검증한 경우에만 동의 이력에 기록합니다.

국외 전송·저장과 클라우드 처리
사진 원본은 업로드할 때 암호화된 HTTPS 통신으로 Amazon Web Services의 Amazon S3 호주 시드니 리전(ap-southeast-2)에 전송되어 비공개·AES256 암호화 방식으로 저장됩니다. 목적은 회원 사진 기록의 보관·조회·삭제입니다.
사진 열람과 서비스 요청 처리는 Vercel의 미국 서버(현재 워싱턴 D.C. iad1 배포)를 거칠 수 있습니다. 계정·날짜·동의·연결 기록 데이터베이스는 Neon의 싱가포르 프로젝트를 사용합니다. 이들은 해당 기능을 제공하기 위한 클라우드 처리에 사용하며, 외부 AI 사진 분석용 제공과 구분합니다. 처리 지역이나 목적을 바꾸기 전에는 안내와 필요한 동의를 다시 확인합니다.

보관과 삭제
사진과 연결 기록은 사용자가 직접 삭제하거나 회원 탈퇴 처리를 마칠 때까지 보관합니다. 날짜별 기록을 끝내지 못한 업로드 사진도 삭제 대상에 포함되며, 업로드 링크가 만료됐다는 이유만으로 사진까지 지워졌다고 표시하지 않습니다.
개인정보·사진 관리에서 사진 원본만 지울지 연결 기록도 함께 지울지 선택합니다. 사진 원본만 지우면 날짜·관리 안내 등 연결 기록은 남습니다. 상담 노트에 직접 담은 날짜·텍스트 사본은 사진 원본과 별도로 남으며 노트에서 따로 관리합니다. 회원 탈퇴에서는 계정에 연결된 사진과 기록을 함께 정리합니다.
스토리지와 선택한 기록 처리가 확인돼야 삭제 완료입니다. 일부 실패 시 완료로 표시하지 않으며, 사진 개별 삭제는 표시를 차단한 상태로 재시도합니다. 이미 발급한 업로드 링크가 유효하면 삭제 완료까지 대기해야 할 수 있습니다.
동의 이력은 계정과 연결해 관리하며 회원 탈퇴 시 함께 정리합니다. 사진 원본과 별개인 운영 로그·DB 복구 이력·탈퇴 처리 감사정보의 보관 기간을 이 안내에서 임의의 숫자로 보장하지 않습니다. 해당 항목의 확인이나 권리 행사는 위 문의처로 요청할 수 있습니다.

거부·철회와 다른 기능 이용
동의하지 않아도 문진·가이드·루틴 등 사진 저장을 요구하지 않는 기능을 이용할 수 있습니다. 동의하지 않으면 서버에 사진 기록을 저장할 수 없습니다.
개인정보·사진 관리에서 사진 수집 동의를 철회할 수 있습니다. 철회 뒤 새 업로드 링크 발급과 기록 완료는 차단됩니다. 이미 발급된 전송 링크는 만료 전까지 유효할 수 있습니다. 기존 사진의 삭제는 별도 범위 확인을 거쳐 직접 요청하거나 회원 탈퇴로 정리합니다. 동의 철회와 사진 삭제의 범위가 다름을 확인한 뒤 선택해 주세요.

이 안내는 회원 사진 기록 기능의 수집·이용 및 국외 처리 범위를 설명합니다. 다른 기능까지 포함하는 전체 개인정보 처리방침이나 법률 검토 완료를 의미하지 않습니다.$policy$;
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
    IF spec.name<>'20261204000000_member_photo_consent' THEN RAISE EXCEPTION 'Existing migration missing: %',spec.name; END IF;
    IF encode(sha256(convert_to(migration_sql,'UTF8')),'hex')<>spec.checksum THEN RAISE EXCEPTION 'New migration payload mismatch. Stop.'; END IF;
    EXECUTE migration_sql;
    INSERT INTO public._prisma_migrations(id,checksum,finished_at,migration_name,logs,rolled_back_at,started_at,applied_steps_count) VALUES(gen_random_uuid()::text,spec.checksum,CURRENT_TIMESTAMP,spec.name,NULL,NULL,CURRENT_TIMESTAMP,1);
  END LOOP;
  IF (SELECT count(*) FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL)<>22 THEN RAISE EXCEPTION 'Unexpected completed migration count. Stop.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE n.nspname='public' AND c.relname='user_consent_histories' AND a.attname='overseas_agreed' AND a.atttypid='boolean'::regtype AND a.attnotnull AND pg_get_expr(d.adbin,d.adrelid)='false') THEN RAISE EXCEPTION 'Separate consent column mismatch. Stop.'; END IF;
  SELECT md5(coalesce(jsonb_agg(to_jsonb(h)-'overseas_agreed' ORDER BY h.id)::text,'[]')) INTO after_consent FROM public.user_consent_histories h;
  SELECT jsonb_build_array((SELECT count(*) FROM public.users),(SELECT count(*) FROM public.products),(SELECT count(*) FROM public.daily_snapshots),(SELECT count(*) FROM public.snapshot_upload_sessions),(SELECT count(*) FROM public.image_upload_sessions),(SELECT count(*) FROM public.diagnostic_sessions),(SELECT count(*) FROM public.consultation_notes),(SELECT count(*) FROM public.skincare_routines),(SELECT count(*) FROM public.skincare_goals),(SELECT count(*) FROM public.photo_deletions)) INTO after_counts;
  IF before_counts IS DISTINCT FROM after_counts OR before_consent IS DISTINCT FROM after_consent THEN RAISE EXCEPTION 'Existing records or consent facts changed. Stop.'; END IF;
  INSERT INTO public.consent_terms_versions(id,consent_type,version,title,content_markdown,is_active,enacted_at) VALUES('19a4ac51-7c2a-4579-a168-9d1043b7c408','BIOMETRIC_FACE_DATA','member-photos-2026-12-04-v1','회원 사진 기록 수집·이용 및 국외 처리 안내',policy_text,false,CURRENT_TIMESTAMP) ON CONFLICT DO NOTHING;
  IF NOT EXISTS (SELECT 1 FROM public.consent_terms_versions WHERE id='19a4ac51-7c2a-4579-a168-9d1043b7c408' AND consent_type='BIOMETRIC_FACE_DATA' AND version='member-photos-2026-12-04-v1' AND title='회원 사진 기록 수집·이용 및 국외 처리 안내' AND content_markdown=policy_text AND enacted_at<=CURRENT_TIMESTAMP) THEN RAISE EXCEPTION 'Policy version collision or future enactment. Do not overwrite published terms.'; END IF;
  UPDATE public.consent_terms_versions SET is_active=false WHERE consent_type='BIOMETRIC_FACE_DATA' AND is_active=true AND id<>'19a4ac51-7c2a-4579-a168-9d1043b7c408';
  UPDATE public.consent_terms_versions SET is_active=true WHERE id='19a4ac51-7c2a-4579-a168-9d1043b7c408';
  RAISE NOTICE 'Complete: 22 matching migrations; existing records/consent facts preserved; new member photo consent published.';
END $release_member_photos$;
SELECT count(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) AS completed_migrations,count(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL) AS unfinished_migrations FROM public._prisma_migrations;
SELECT version,title,is_active FROM public.consent_terms_versions WHERE id='19a4ac51-7c2a-4579-a168-9d1043b7c408';
