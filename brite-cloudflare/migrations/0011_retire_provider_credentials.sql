-- Preserve legacy encrypted values in this database until the owner authorizes erasure.
-- The application has no reader or writer for these records.
CREATE TABLE retired_provider_credentials (
  provider TEXT PRIMARY KEY,
  encrypted_value TEXT NOT NULL
);
INSERT INTO retired_provider_credentials (provider, encrypted_value)
SELECT provider, cipher FROM api_providers WHERE length(cipher) > 0;
ALTER TABLE api_providers DROP COLUMN cipher;
