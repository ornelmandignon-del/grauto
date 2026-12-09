/**
 * Données de l'application dans PostgreSQL (Neon).
 *
 * Véhicules, conversations, messages et FAQ quittent `data/db.json` : chaque
 * élément vit dans une ligne JSONB, avec sa position d'affichage. Un
 * redéploiement relit donc les mêmes données depuis la base.
 *
 * Le JSON est gardé tel quel (une colonne `data`) : le serveur continue de
 * travailler sur ses types TypeScript, et la base n'impose pas un schéma
 * colonne par colonne.
 */
import type { Pool, PoolClient } from '@neondatabase/serverless';
import type { Vehicle, ChatConversation, ChatMessage } from '../src/types';

export interface AppDataSnapshot {
  vehicles: Vehicle[];
  conversations: ChatConversation[];
  messages: Record<string, ChatMessage[]>;
  // La FAQ applicative (FAQItem) vit dans server.ts ; seule la clé compte ici.
  faqs: Array<{ id: string }>;
}

const TABLES: Record<'vehicles' | 'conversations' | 'faqs', string> = {
  vehicles: 'app_vehicles',
  conversations: 'app_conversations',
  faqs: 'app_faqs',
};

const CREATE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS app_vehicles (
    id         TEXT PRIMARY KEY,
    position   INTEGER NOT NULL DEFAULT 0,
    data       JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS app_conversations (
    id         TEXT PRIMARY KEY,
    position   INTEGER NOT NULL DEFAULT 0,
    data       JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS app_messages (
    id              TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    position        INTEGER NOT NULL DEFAULT 0,
    data            JSONB NOT NULL,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS app_messages_conversation_idx ON app_messages (conversation_id)`,
  `CREATE TABLE IF NOT EXISTS app_faqs (
    id         TEXT PRIMARY KEY,
    position   INTEGER NOT NULL DEFAULT 0,
    data       JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
];

/** Crée les tables si elles manquent (idempotent, sûr à chaque démarrage). */
export async function ensureAppTables(pool: Pool): Promise<void> {
  for (const statement of CREATE_STATEMENTS) {
    await pool.query(statement);
  }
}

/** Lit les quatre collections. `null` si la base est encore vide. */
export async function readAppData(pool: Pool): Promise<AppDataSnapshot | null> {
  const [vehicles, conversations, messages, faqs] = await Promise.all([
    pool.query('SELECT data FROM app_vehicles ORDER BY position'),
    pool.query('SELECT data FROM app_conversations ORDER BY position'),
    pool.query('SELECT data FROM app_messages ORDER BY position'),
    pool.query('SELECT data FROM app_faqs ORDER BY position'),
  ]);

  if (
    vehicles.rowCount === 0 &&
    conversations.rowCount === 0 &&
    messages.rowCount === 0 &&
    faqs.rowCount === 0
  ) {
    return null;
  }

  const messagesByConversation: Record<string, ChatMessage[]> = {};
  for (const row of messages.rows) {
    const message = row.data as ChatMessage;
    (messagesByConversation[message.conversationId] ||= []).push(message);
  }

  return {
    vehicles: vehicles.rows.map((row) => row.data as Vehicle),
    conversations: conversations.rows.map((row) => row.data as ChatConversation),
    messages: messagesByConversation,
    faqs: faqs.rows.map((row) => row.data as { id: string }),
  };
}

/** Remplace les collections par ce contenu, dans une transaction. */
export async function writeAppData(pool: Pool, snapshot: AppDataSnapshot): Promise<void> {
  const client: PoolClient = await pool.connect();
  try {
    await client.query('BEGIN');

    await replaceRows(client, TABLES.vehicles, snapshot.vehicles);
    await replaceRows(client, TABLES.conversations, snapshot.conversations);
    await replaceRows(client, TABLES.faqs, snapshot.faqs);

    const messages = Object.values(snapshot.messages).flat();
    for (let index = 0; index < messages.length; index += 1) {
      const message = messages[index];
      await client.query(
        `INSERT INTO app_messages (id, conversation_id, position, data, updated_at)
         VALUES ($1, $2, $3, $4::jsonb, now())
         ON CONFLICT (id) DO UPDATE SET
           conversation_id = EXCLUDED.conversation_id,
           position = EXCLUDED.position,
           data = EXCLUDED.data,
           updated_at = now()`,
        [message.id, message.conversationId, index, JSON.stringify(message)]
      );
    }
    await client.query('DELETE FROM app_messages WHERE NOT (id = ANY($1::text[]))', [
      messages.map((message) => message.id),
    ]);

    await client.query('COMMIT');
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* la connexion est peut-être déjà perdue */
    }
    throw error;
  } finally {
    client.release();
  }
}

/** Écrit une liste d'objets avec `id`, en supprimant les lignes disparues. */
async function replaceRows(
  client: PoolClient,
  table: string,
  rows: Array<{ id: string }>
): Promise<void> {
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    await client.query(
      `INSERT INTO ${table} (id, position, data, updated_at)
       VALUES ($1, $2, $3::jsonb, now())
       ON CONFLICT (id) DO UPDATE SET
         position = EXCLUDED.position,
         data = EXCLUDED.data,
         updated_at = now()`,
      [row.id, index, JSON.stringify(row)]
    );
  }
  await client.query(`DELETE FROM ${table} WHERE NOT (id = ANY($1::text[]))`, [
    rows.map((row) => row.id),
  ]);
}
