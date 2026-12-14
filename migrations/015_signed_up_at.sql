-- When someone made their account (set a password). People added to the email list first get this when they sign up.
ALTER TABLE users ADD COLUMN IF NOT EXISTS signed_up_at timestamptz;
UPDATE users SET signed_up_at = created_at WHERE signed_up_at IS NULL AND password_hash IS NOT NULL;
