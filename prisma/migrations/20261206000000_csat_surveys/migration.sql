-- CreateEnum
CREATE TYPE "CsatStatus" AS ENUM ('COMPLETED', 'DISMISSED_TEMPORARY', 'DISMISSED_PERMANENT');

-- CreateTable
CREATE TABLE "csat_surveys" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "first_report_id" TEXT NOT NULL,
    "status" "CsatStatus" NOT NULL,
    "rating" INTEGER,
    "satisfied_category" TEXT,
    "feedback_comment" VARCHAR(100),
    "dismissed_until" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "csat_surveys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "csat_action_receipts" (
    "id" TEXT NOT NULL,
    "survey_id" TEXT NOT NULL,
    "key_digest" TEXT NOT NULL,
    "payload_digest" TEXT NOT NULL,
    "status" "CsatStatus" NOT NULL,
    "processed_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "csat_action_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "csat_surveys_user_id_key" ON "csat_surveys"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "csat_action_receipts_survey_id_key_digest_key" ON "csat_action_receipts"("survey_id", "key_digest");

-- AddForeignKey
ALTER TABLE "csat_surveys" ADD CONSTRAINT "csat_surveys_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "csat_action_receipts" ADD CONSTRAINT "csat_action_receipts_survey_id_fkey" FOREIGN KEY ("survey_id") REFERENCES "csat_surveys"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- The database enforces meaningful state even when a writer bypasses the API.
ALTER TABLE "csat_surveys" ADD CONSTRAINT "csat_rating_and_state" CHECK (
  ("status" = 'COMPLETED' AND "rating" IS NOT NULL AND "rating" BETWEEN 1 AND 5 AND "dismissed_until" IS NULL)
  OR ("status" = 'DISMISSED_TEMPORARY' AND "rating" IS NULL AND "dismissed_until" IS NOT NULL AND "satisfied_category" IS NULL AND "feedback_comment" IS NULL)
  OR ("status" = 'DISMISSED_PERMANENT' AND "rating" IS NULL AND "dismissed_until" IS NULL AND "satisfied_category" IS NULL AND "feedback_comment" IS NULL)
);
ALTER TABLE "csat_surveys" ADD CONSTRAINT "csat_category" CHECK ("satisfied_category" IS NULL OR "satisfied_category" IN ('PRODUCT_RECOMMENDATION','PROCEDURE_GUIDE','SKIN_TYPE_ACCURACY','OTHER'));
ALTER TABLE "csat_action_receipts" ADD CONSTRAINT "csat_receipt_digests" CHECK ("key_digest" ~ '^[a-f0-9]{64}$' AND "payload_digest" ~ '^[a-f0-9]{64}$');
