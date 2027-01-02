-- DESIGN / STAGING REVIEW ONLY. Not in automatic migrations. Ends in ROLLBACK.
BEGIN;
CREATE SCHEMA IF NOT EXISTS clip_private;
REVOKE ALL ON SCHEMA clip_private FROM PUBLIC, anon, authenticated;
CREATE TABLE clip_private.interest (
  email text PRIMARY KEY CHECK (length(email) <= 254 AND email = lower(btrim(email))),
  language text NOT NULL CHECK (language IN ('ka', 'en')),
  consent_version text NOT NULL DEFAULT 'clips-opening-v1',
  created_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed'))
);
CREATE TABLE clip_private.interest_attempts (
  ip_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON clip_private.interest_attempts (created_at);
CREATE INDEX ON clip_private.interest_attempts (ip_hash, created_at);
ALTER TABLE clip_private.interest ENABLE ROW LEVEL SECURITY;
ALTER TABLE clip_private.interest_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA clip_private FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.register_clip_interest(p_email text, p_language text, p_ip_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_email IS NULL OR length(p_email) > 254 OR p_email <> lower(btrim(p_email))
     OR p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     OR p_language IS NULL OR p_language NOT IN ('ka', 'en')
     OR p_ip_hash IS NULL OR p_ip_hash !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'Invalid interest request';
  END IF;
  -- Serialize this tiny opt-in list, so concurrent calls cannot race quota checks.
  PERFORM pg_catalog.pg_advisory_xact_lock(783492165);
  IF (SELECT count(*) FROM clip_private.interest_attempts WHERE created_at > now() - interval '1 hour') >= 100
     OR (SELECT count(*) FROM clip_private.interest_attempts WHERE ip_hash = p_ip_hash AND created_at > now() - interval '1 hour') >= 3
     OR (SELECT count(*) FROM clip_private.interest) >= 2000 THEN
    RETURN false;
  END IF;
  INSERT INTO clip_private.interest_attempts (ip_hash) VALUES (p_ip_hash);
  INSERT INTO clip_private.interest (email, language) VALUES (p_email, p_language)
    ON CONFLICT (email) DO NOTHING;
  -- Generic success for both new and existing addresses; never exposes list membership.
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.register_clip_interest(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_clip_interest(text, text, text) TO service_role;
ROLLBACK;
