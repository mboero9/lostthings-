CREATE EXTENSION IF NOT EXISTS postgis;
CREATE TABLE IF NOT EXISTS schema_migrations(version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 email text NOT NULL UNIQUE CHECK(email=lower(email)),
 display_name text NOT NULL,
 password_hash text NOT NULL,
 email_verified_at timestamptz,
 role text NOT NULL DEFAULT 'user' CHECK(role IN ('user','moderator','admin','partner')),
 terms_version text NOT NULL DEFAULT '2026-10-25',
 terms_accepted_at timestamptz NOT NULL DEFAULT now(),
 adult_confirmed boolean NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 deleted_at timestamptz
);
CREATE TABLE auth_sessions (
 id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE TABLE email_tokens (
 token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 purpose text NOT NULL CHECK(purpose IN ('verify','reset')),
 expires_at timestamptz NOT NULL, used_at timestamptz
);
CREATE TABLE posts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 publisher_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('lost','found')),
 category text NOT NULL CHECK(category IN ('documents','wallets','keys','electronics','pets','other')),
 title text NOT NULL, description text NOT NULL, occurred_on date NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','matched','returned','hidden','expired')),
 public_location geography(Point,4326) NOT NULL,
 exact_location_cipher text,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '60 days',
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX posts_geo_idx ON posts USING gist(public_location);
CREATE INDEX posts_feed_idx ON posts(status,category,created_at DESC,id);
CREATE TABLE photos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 post_id uuid NOT NULL REFERENCES posts ON DELETE CASCADE,
 data bytea NOT NULL CHECK(octet_length(data)<=2000000),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE claims (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 post_id uuid NOT NULL REFERENCES posts ON DELETE CASCADE,
 claimant_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 proof_cipher text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected')),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(post_id,claimant_id)
);
CREATE UNIQUE INDEX claims_one_accepted ON claims(post_id) WHERE status='accepted';
CREATE TABLE messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 claim_id uuid NOT NULL REFERENCES claims ON DELETE CASCADE,
 sender_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 body_cipher text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_thread_idx ON messages(claim_id,created_at,id);
CREATE TABLE returns (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 post_id uuid NOT NULL UNIQUE REFERENCES posts ON DELETE CASCADE,
 claim_id uuid NOT NULL UNIQUE REFERENCES claims ON DELETE CASCADE,
 owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 finder_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 owner_confirmed boolean NOT NULL DEFAULT false,
 finder_confirmed boolean NOT NULL DEFAULT false,
 reward_status text NOT NULL DEFAULT 'awaiting' CHECK(reward_status IN ('awaiting','pending','approved','rejected')),
 created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz,
 CHECK(owner_id<>finder_id)
);
CREATE TABLE blocks (
 blocker_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 blocked_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 PRIMARY KEY(blocker_id,blocked_id), CHECK(blocker_id<>blocked_id)
);
CREATE TABLE reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 reporter_id uuid REFERENCES users ON DELETE SET NULL,
 post_id uuid NOT NULL REFERENCES posts ON DELETE CASCADE,
 claim_id uuid REFERENCES claims ON DELETE CASCADE,
 reason text NOT NULL CHECK(reason IN ('false','abuse','personal_data','scam','other')),
 detail_cipher text NOT NULL,
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE partners (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL,
 active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE partner_members (
 user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 partner_id uuid NOT NULL REFERENCES partners ON DELETE CASCADE,
 PRIMARY KEY(user_id,partner_id)
);
CREATE TABLE coupons (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 partner_id uuid NOT NULL REFERENCES partners ON DELETE RESTRICT,
 title text NOT NULL, terms text NOT NULL,
 points_cost integer NOT NULL CHECK(points_cost>0),
 stock integer NOT NULL CHECK(stock>=0),
 expires_at timestamptz NOT NULL, active boolean NOT NULL DEFAULT true
);
CREATE TABLE redemptions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid REFERENCES users ON DELETE SET NULL,
 coupon_id uuid NOT NULL REFERENCES coupons ON DELETE RESTRICT,
 idempotency_key text NOT NULL,
 code_hash text NOT NULL UNIQUE, code_cipher text NOT NULL,
 status text NOT NULL DEFAULT 'issued' CHECK(status IN ('issued','used','cancelled')),
 created_at timestamptz NOT NULL DEFAULT now(), used_at timestamptz,
 UNIQUE(user_id,idempotency_key)
);
CREATE TABLE points_ledger (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid REFERENCES users ON DELETE SET NULL,
 delta integer NOT NULL CHECK(delta<>0),
 return_id uuid UNIQUE REFERENCES returns ON DELETE SET NULL,
 redemption_id uuid UNIQUE REFERENCES redemptions ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((delta>0 AND redemption_id IS NULL) OR (delta<0 AND return_id IS NULL))
);
CREATE INDEX ledger_balance_idx ON points_ledger(user_id);
CREATE TABLE audit_log (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid REFERENCES users ON DELETE SET NULL,
 action text NOT NULL, target_id uuid, reason text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE rate_buckets (
 key text NOT NULL, bucket bigint NOT NULL, hits integer NOT NULL,
 expires_at timestamptz NOT NULL DEFAULT now()+interval '1 day',
 PRIMARY KEY(key,bucket)
);
INSERT INTO schema_migrations(version) VALUES(1);
