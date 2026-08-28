CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS api_keys (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key_hash   TEXT NOT NULL UNIQUE,
  client_id  TEXT NOT NULL,
  tier       TEXT NOT NULL DEFAULT 'default',
  is_active  BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- SHA-256 hash of 'demo-key-abc123'
INSERT INTO api_keys (key_hash, client_id, tier, is_active)
VALUES (
  '727be586f9ffb1c8b8255bb42fd105aa2a89b53b37d040354c78742671a9f0e3',
  'demo-client',
  'default',
  true
)
ON CONFLICT (key_hash) DO NOTHING;
