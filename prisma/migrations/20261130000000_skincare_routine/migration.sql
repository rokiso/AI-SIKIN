CREATE TABLE "skincare_routines" (
  "user_id" TEXT NOT NULL,
  "plan" JSONB NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 0 CHECK ("revision" >= 0),
  "updated_at" TIMESTAMPTZ NOT NULL,
  CONSTRAINT "skincare_routines_pkey" PRIMARY KEY ("user_id"),
  CONSTRAINT "skincare_routines_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "skincare_routine_days" (
  "user_id" TEXT NOT NULL,
  "record_date" DATE NOT NULL,
  "am_used" JSONB NOT NULL,
  "pm_used" JSONB NOT NULL,
  "note" TEXT NOT NULL DEFAULT '',
  "updated_at" TIMESTAMPTZ NOT NULL,
  CONSTRAINT "skincare_routine_days_pkey" PRIMARY KEY ("user_id", "record_date"),
  CONSTRAINT "skincare_routine_days_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "skincare_routines"("user_id") ON DELETE CASCADE ON UPDATE CASCADE
);
