-- Borradores creados por asistentes de IA a través del servidor MCP.
-- Sólo guardan texto público ya validado. El enlace (token) se guarda como hash
-- y vence a las 24 horas: quien tiene el enlace revisa, inicia sesión y publica.
CREATE TABLE post_drafts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 token_hash text NOT NULL UNIQUE,
 kind text NOT NULL CHECK(kind IN ('lost','found')),
 category text NOT NULL CHECK(category IN ('documents','wallets','keys','electronics','pets','other')),
 title text NOT NULL,
 description text NOT NULL,
 occurred_on date NOT NULL,
 place text NOT NULL,
 latitude double precision CHECK(latitude BETWEEN -80 AND 80),
 longitude double precision CHECK(longitude BETWEEN -180 AND 180),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '24 hours'
);
CREATE INDEX post_drafts_expiry_idx ON post_drafts(expires_at);
INSERT INTO schema_migrations(version) VALUES(2);
