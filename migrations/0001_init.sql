-- GRAUTOMOBILE — schema D1 (SQLite) : remplace db/schema.sql (Neon/PostgreSQL).
-- Les dates sont stockees en texte (ISO 8601, comme les sauvegardes JSON).
-- Les JSON sont stockes en texte (TEXT).

-- Tables Better Auth (memes colonnes que la version PostgreSQL).
CREATE TABLE IF NOT EXISTS "user" (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  "emailVerified" INTEGER NOT NULL DEFAULT 0,
  image         TEXT,
  "createdAt"   TEXT NOT NULL,
  "updatedAt"   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS "session" (
  id          TEXT PRIMARY KEY,
  "expiresAt" TEXT NOT NULL,
  token       TEXT NOT NULL UNIQUE,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId"    TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS session_user_id_idx ON "session"("userId");

CREATE TABLE IF NOT EXISTS "account" (
  id                      TEXT PRIMARY KEY,
  "accountId"             TEXT NOT NULL,
  "providerId"            TEXT NOT NULL,
  "userId"                TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  "accessToken"           TEXT,
  "refreshToken"          TEXT,
  "idToken"               TEXT,
  "accessTokenExpiresAt"  TEXT,
  "refreshTokenExpiresAt" TEXT,
  scope                   TEXT,
  password                TEXT,
  "createdAt"             TEXT NOT NULL,
  "updatedAt"             TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS account_user_id_idx ON "account"("userId");

CREATE TABLE IF NOT EXISTS "verification" (
  id         TEXT PRIMARY KEY,
  identifier TEXT NOT NULL,
  value      TEXT NOT NULL,
  "expiresAt" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS verification_identifier_idx ON "verification"(identifier);

-- Favoris synchronises, rattaches au compte.
CREATE TABLE IF NOT EXISTS account_favorites (
  user_id      TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  favorite_ids TEXT NOT NULL DEFAULT '[]',
  updated_at   TEXT NOT NULL
);

-- Catalogue, messagerie, FAQ : une ligne JSON par element.
CREATE TABLE IF NOT EXISTS app_vehicles (
  id         TEXT PRIMARY KEY,
  position   INTEGER NOT NULL DEFAULT 0,
  data       TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_conversations (
  id         TEXT PRIMARY KEY,
  position   INTEGER NOT NULL DEFAULT 0,
  data       TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_messages (
  id              TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  position        INTEGER NOT NULL DEFAULT 0,
  data            TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS app_messages_conversation_idx ON app_messages (conversation_id);

CREATE TABLE IF NOT EXISTS app_faqs (
  id         TEXT PRIMARY KEY,
  position   INTEGER NOT NULL DEFAULT 0,
  data       TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_records (
  collection TEXT NOT NULL,
  id         TEXT NOT NULL,
  position   INTEGER NOT NULL DEFAULT 0,
  data       TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (collection, id)
);

-- Photos : metadonnees seulement. La colonne data reste vide (X'') ; le
-- contenu est stocke par blocs dans app_media_chunks (voir 0002_media_chunks.sql).
CREATE TABLE IF NOT EXISTS app_media (
  id         TEXT PRIMARY KEY,
  mime       TEXT NOT NULL,
  byte_size  INTEGER NOT NULL,
  data       BLOB NOT NULL,
  created_at TEXT NOT NULL
);

-- Compteurs de limites de debit (connexion, messagerie).
CREATE TABLE IF NOT EXISTS app_rate_limits (
  key      TEXT PRIMARY KEY,
  count    INTEGER NOT NULL,
  reset_at TEXT NOT NULL
);
