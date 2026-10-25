-- Apply with the migration/DB-owner account, AFTER 001_initial.sql.
-- Assign a separate LOGIN/password via your hosting control plane / secret manager.
-- This template intentionally contains no credential.
DO $$ BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='lost_api') THEN
    CREATE ROLE lost_api NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
  END IF;
END $$;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO lost_api;
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO lost_api;
REVOKE ALL ON schema_migrations FROM lost_api;
REVOKE UPDATE,DELETE ON points_ledger,audit_log FROM lost_api;
-- API never owns tables, creates extensions or runs migrations.
-- Cleanup runs with a separate operator role; validate deletion and FK cascades before rollout.
