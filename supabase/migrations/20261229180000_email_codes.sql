-- New accounts prove their email address with a six-digit code before they can sign in.
ALTER TABLE auth.users ADD COLUMN email_confirmed_at timestamptz;
UPDATE auth.users SET email_confirmed_at = created_at;

-- One code for each account at a time. Only a hash is kept.
CREATE TABLE auth.email_codes (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  tries int NOT NULL DEFAULT 0,
  sent_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
