CREATE TABLE "photo_deletions" (
  "id" TEXT PRIMARY KEY,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('SNAPSHOT','DIAGNOSTIC_UPLOAD','SNAPSHOT_UPLOAD')),
  "target_id" TEXT NOT NULL,
  "s3_key" TEXT NOT NULL UNIQUE,
  "scope" TEXT NOT NULL CHECK ("scope" IN ('PHOTO_ONLY','PHOTO_AND_RECORD')),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMPTZ
);
CREATE INDEX "photo_deletions_user_id_created_at_idx" ON "photo_deletions"("user_id","created_at");
