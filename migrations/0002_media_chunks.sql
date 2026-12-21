-- Photos stockees par morceaux : D1 limite chaque requete SQL a 100 Ko, donc
-- une photo (jusqu'a 245 Ko) est decoupee en blocs de 24 Ko. Le Worker
-- reconstitue l'image a la lecture (/api/media/:id).
-- app_media.data reste vide (X'') pour les nouvelles lignes.
CREATE TABLE IF NOT EXISTS app_media_chunks (
  id          TEXT NOT NULL REFERENCES app_media(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  data        BLOB NOT NULL,
  PRIMARY KEY (id, chunk_index)
);
