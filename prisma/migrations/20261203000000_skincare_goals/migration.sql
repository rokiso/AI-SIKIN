-- One owner-scoped document; no copy of routine/photo records or achievement scores.
CREATE TABLE "skincare_goals" (
  "user_id" TEXT NOT NULL,
  "goals" JSONB NOT NULL DEFAULT '[]',
  "revision" INTEGER NOT NULL DEFAULT 0,
  "updated_at" TIMESTAMPTZ NOT NULL,
  CONSTRAINT "skincare_goals_pkey" PRIMARY KEY ("user_id"),
  CONSTRAINT "skincare_goals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "skincare_goals_document_limit" CHECK (jsonb_typeof("goals") = 'array' AND jsonb_array_length("goals") <= 3),
  CONSTRAINT "skincare_goals_revision_nonnegative" CHECK ("revision" >= 0)
);
