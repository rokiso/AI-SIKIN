-- Add a separate immutable decision; existing consent never implies overseas consent.
ALTER TABLE user_consent_histories
  ADD COLUMN overseas_agreed BOOLEAN NOT NULL DEFAULT FALSE;
