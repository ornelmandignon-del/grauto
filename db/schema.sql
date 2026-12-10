-- GRAUTOMOBILE — schéma applicatif (Neon / PostgreSQL)
--
-- Les tables d'authentification (`user`, `session`, `account`, `verification`)
-- sont créées par Better Auth lui-même, via son API de migration :
--   node node_modules/tsx/dist/cli.mjs scripts/migrate-auth.ts
-- Better Auth 1.7 utilise des colonnes camelCase entre guillemets ; ne pas les
-- redéfinir ici, sous peine de provoquer un SCHEMA_MISMATCH au démarrage.
--
-- Ce fichier ne contient donc que les tables propres à l'application.

-- Favoris synchronisés, rattachés au compte (remplace la collection Firestore
-- user_favorites : plus de collection publique, plus de code d'appairage).
CREATE TABLE IF NOT EXISTS account_favorites (
  user_id      TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  favorite_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Données du catalogue, de la messagerie et des collections simples, sorties
-- de data/db.json (le fichier ne sert plus que d'import au premier démarrage).
-- Une ligne JSONB par élément, avec sa position d'affichage : le serveur relit
-- ces tables à chaque démarrage, donc un redéploiement ne perd rien.
-- Le serveur crée aussi ces tables lui-même au démarrage (CREATE TABLE IF NOT
-- EXISTS), ce qui rend cette migration facultative mais utile pour un contrôle.
CREATE TABLE IF NOT EXISTS app_vehicles (
  id         TEXT PRIMARY KEY,
  position   INTEGER NOT NULL DEFAULT 0,
  data       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_conversations (
  id         TEXT PRIMARY KEY,
  position   INTEGER NOT NULL DEFAULT 0,
  data       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_messages (
  id              TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  position        INTEGER NOT NULL DEFAULT 0,
  data            JSONB NOT NULL,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS app_messages_conversation_idx ON app_messages (conversation_id);

CREATE TABLE IF NOT EXISTS app_faqs (
  id         TEXT PRIMARY KEY,
  position   INTEGER NOT NULL DEFAULT 0,
  data       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Collections simples, une ligne par élément : favoris, alertes,
-- notifications d'alerte, abonnés, catégories, signalements et centres
-- d'intérêt. La colonne `collection` remplace une table par collection.
CREATE TABLE IF NOT EXISTS app_records (
  collection TEXT NOT NULL,
  id         TEXT NOT NULL,
  position   INTEGER NOT NULL DEFAULT 0,
  data       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (collection, id)
);

-- Photos envoyées depuis le formulaire d'annonce. Le fichier vit en base, et
-- l'annonce garde seulement l'URL /api/media/<id> : la liste des véhicules
-- reste légère.
CREATE TABLE IF NOT EXISTS app_media (
  id         TEXT PRIMARY KEY,
  mime       TEXT NOT NULL,
  byte_size  INTEGER NOT NULL,
  data       BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Le balayage horaire vérifie si une photo est encore utilisée par une annonce.
-- L'index GIN répond à `data->'images' ? '/api/media/<id>'` sans lire toutes
-- les annonces, et l'index sur created_at limite la boucle aux photos âgées.
CREATE INDEX IF NOT EXISTS app_vehicles_images_gin ON app_vehicles USING GIN ((data->'images'));
CREATE INDEX IF NOT EXISTS app_media_created_at_idx ON app_media (created_at);

-- Compteurs des limites de débit (connexion, messagerie), partagés par toutes
-- les instances : une seule ligne par clé, mise à jour en une écriture atomique.
CREATE TABLE IF NOT EXISTS app_rate_limits (
  key      TEXT PRIMARY KEY,
  count    INTEGER NOT NULL,
  reset_at TIMESTAMPTZ NOT NULL
);
