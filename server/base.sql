-- The parts of Supabase that the migrations in supabase/migrations rely on.
-- The roles anon, authenticated and service_role are made by deploy/setup-database.sh.
CREATE SCHEMA auth;

CREATE TABLE auth.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash text NOT NULL,
  raw_user_meta_data jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Only a hash is kept, so a copy of the database cannot be used to sign in.
CREATE TABLE auth.refresh_tokens (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX ON auth.refresh_tokens (user_id);

-- Who the current request is from. The server sets it for each request.
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('request.uid', true), '')::uuid $$;

GRANT USAGE ON SCHEMA auth, public TO authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated, service_role;

CREATE PUBLICATION supabase_realtime;
