-- One private note per account; no public or shareable identifier.
CREATE TABLE "consultation_notes" (
  "user_id" TEXT NOT NULL,
  "content" JSONB,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "updated_at" TIMESTAMPTZ NOT NULL,
  CONSTRAINT "consultation_notes_pkey" PRIMARY KEY ("user_id"),
  CONSTRAINT "consultation_notes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
