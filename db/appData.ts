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
 *
 * Deux serveurs peuvent tourner en même temps : une sauvegarde ne touche que
 * les lignes modifiées par ce processus, et ne supprime qu'une ligne que ce
 * processus a réellement retirée. Les données de l'autre instance restent donc
 * en place.
 */
import type { Pool, PoolClient } from '@neondatabase/serverless';
import type { Vehicle, ChatConversation, ChatMessage } from '../src/types';

export interface AppDataSnapshot {
  vehicles: Vehicle[];
  conversations: ChatConversation[];
  messages: Record<string, ChatMessage[]>;
  // La FAQ applicative (FAQItem) vit dans server.ts ; seule la clé compte ici.
  faqs: Array<{ id: string }>;
  /** Collections simples (favoris, alertes, abonnés, catégories, signalements,
   * centres d'intérêt), une ligne par élément dans `app_records`. */
  records: Record<string, Array<{ id: string }>>;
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
  `CREATE TABLE IF NOT EXISTS app_records (
    collection TEXT NOT NULL,
    id         TEXT NOT NULL,
    position   INTEGER NOT NULL DEFAULT 0,
    data       JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (collection, id)
  )`,
  `CREATE TABLE IF NOT EXISTS app_media (
    id         TEXT PRIMARY KEY,
    mime       TEXT NOT NULL,
    byte_size  INTEGER NOT NULL,
    data       BYTEA NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // Le balayage cherche chaque photo dans le tableau `images` des annonces :
  // cet index GIN évite de relire tout le catalogue à chaque passage.
  `CREATE INDEX IF NOT EXISTS app_vehicles_images_gin ON app_vehicles USING GIN ((data->'images'))`,
  // Le balayage ne regarde que les photos assez anciennes.
  `CREATE INDEX IF NOT EXISTS app_media_created_at_idx ON app_media (created_at)`,
];

/** Verrou qui empêche deux instances d'importer le fichier local en même temps. */
const IMPORT_LOCK_KEY = 4_120_869;

/** Crée les tables si elles manquent (idempotent, sûr à chaque démarrage). */
export async function ensureAppTables(pool: Pool): Promise<void> {
  for (const statement of CREATE_STATEMENTS) {
    await pool.query(statement);
  }
}

/** Lit les quatre collections. `null` si la base est encore vide. */
export async function readAppData(pool: Pool): Promise<AppDataSnapshot | null> {
  const [vehicles, conversations, messages, faqs, records] = await Promise.all([
    pool.query('SELECT data FROM app_vehicles ORDER BY position'),
    pool.query('SELECT data FROM app_conversations ORDER BY position'),
    pool.query('SELECT data FROM app_messages ORDER BY position'),
    pool.query('SELECT data FROM app_faqs ORDER BY position'),
    pool.query('SELECT collection, data FROM app_records ORDER BY collection, position'),
  ]);

  if (
    vehicles.rowCount === 0 &&
    conversations.rowCount === 0 &&
    messages.rowCount === 0 &&
    faqs.rowCount === 0 &&
    records.rowCount === 0
  ) {
    return null;
  }

  const messagesByConversation: Record<string, ChatMessage[]> = {};
  for (const row of messages.rows) {
    const message = row.data as ChatMessage;
    (messagesByConversation[message.conversationId] ||= []).push(message);
  }

  const recordsByName: Record<string, Array<{ id: string }>> = {};
  for (const row of records.rows) {
    (recordsByName[row.collection as string] ||= []).push(row.data as { id: string });
  }

  return {
    vehicles: vehicles.rows.map((row) => row.data as Vehicle),
    conversations: conversations.rows.map((row) => row.data as ChatConversation),
    messages: messagesByConversation,
    faqs: faqs.rows.map((row) => row.data as { id: string }),
    records: recordsByName,
  };
}

/** Contenu d'une ligne telle qu'elle a été écrite : sert de référence pour comparer. */
interface SavedRow {
  position: number;
  json: string;
}

/** Photo sérialisée : la mémoire du dernière état écrit en base par ce processus. */
export interface AppDataIndex {
  vehicles: Map<string, SavedRow>;
  conversations: Map<string, SavedRow>;
  messages: Map<string, SavedRow>;
  faqs: Map<string, SavedRow>;
  /** Nom de collection -> id -> ligne. */
  records: Map<string, Map<string, SavedRow>>;
}

export interface RowChange<T extends { id: string }> {
  row: T;
  position: number;
}

export interface CollectionChanges<T extends { id: string }> {
  /** Lignes créées ou modifiées. */
  upserts: Array<RowChange<T>>;
  /** Lignes retirées par ce processus. */
  deletedIds: string[];
}

export interface AppDataChanges {
  vehicles: CollectionChanges<Vehicle>;
  conversations: CollectionChanges<ChatConversation>;
  messages: CollectionChanges<ChatMessage>;
  faqs: CollectionChanges<{ id: string }>;
  /** Nom de collection -> lignes à écrire ou à supprimer. */
  records: Record<string, CollectionChanges<{ id: string }>>;
}

type Entry<T extends { id: string }> = { row: T; position: number };

function withPositions<T extends { id: string }>(rows: T[]): Array<Entry<T>> {
  return rows.map((row, position) => ({ row, position }));
}

/** Messages à plat, positionnés dans leur conversation : ajouter un message à
 * une conversation ne décale pas les messages des autres. */
function flattenMessages(messages: Record<string, ChatMessage[]>): Array<Entry<ChatMessage>> {
  const entries: Array<Entry<ChatMessage>> = [];
  for (const list of Object.values(messages)) {
    list.forEach((row, position) => entries.push({ row, position }));
  }
  return entries;
}

function indexEntries<T extends { id: string }>(entries: Array<Entry<T>>): Map<string, SavedRow> {
  const map = new Map<string, SavedRow>();
  for (const { row, position } of entries) {
    map.set(row.id, { position, json: JSON.stringify(row) });
  }
  return map;
}

/** Indexe une photo, sans rien écrire. */
export function indexAppData(snapshot: AppDataSnapshot): AppDataIndex {
  const records = new Map<string, Map<string, SavedRow>>();
  for (const [name, rows] of Object.entries(snapshot.records)) {
    records.set(name, indexEntries(withPositions(rows)));
  }

  return {
    vehicles: indexEntries(withPositions(snapshot.vehicles)),
    conversations: indexEntries(withPositions(snapshot.conversations)),
    messages: indexEntries(flattenMessages(snapshot.messages)),
    faqs: indexEntries(withPositions(snapshot.faqs)),
    records,
  };
}

/**
 * Compare une photo à la précédente et renvoie les seules lignes à écrire.
 * `previous = null` (rien d'écrit encore par ce processus) : tout est nouveau,
 * rien n'est supprimé.
 */
export function diffAppData(
  previous: AppDataIndex | null,
  snapshot: AppDataSnapshot
): { index: AppDataIndex; changes: AppDataChanges | null } {
  const index = indexAppData(snapshot);
  const records: Record<string, CollectionChanges<{ id: string }>> = {};
  const recordNames = new Set([
    ...(previous ? previous.records.keys() : []),
    ...Object.keys(snapshot.records),
  ]);
  for (const name of recordNames) {
    records[name] = diffCollection(
      previous?.records.get(name),
      index.records.get(name) ?? new Map(),
      withPositions(snapshot.records[name] ?? [])
    );
  }

  const changes: AppDataChanges = {
    vehicles: diffCollection(previous?.vehicles, index.vehicles, withPositions(snapshot.vehicles)),
    conversations: diffCollection(
      previous?.conversations,
      index.conversations,
      withPositions(snapshot.conversations)
    ),
    messages: diffCollection(previous?.messages, index.messages, flattenMessages(snapshot.messages)),
    faqs: diffCollection(previous?.faqs, index.faqs, withPositions(snapshot.faqs)),
    records,
  };

  const isTouched = (collection: CollectionChanges<{ id: string }>) =>
    collection.upserts.length > 0 || collection.deletedIds.length > 0;
  const touched =
    [changes.vehicles, changes.conversations, changes.messages, changes.faqs].some(isTouched) ||
    Object.values(changes.records).some(isTouched);
  return { index, changes: touched ? changes : null };
}

function diffCollection<T extends { id: string }>(
  previous: Map<string, SavedRow> | undefined,
  current: Map<string, SavedRow>,
  entries: Array<Entry<T>>
): CollectionChanges<T> {
  const changes: CollectionChanges<T> = { upserts: [], deletedIds: [] };

  for (const entry of entries) {
    const saved = current.get(entry.row.id);
    const before = previous?.get(entry.row.id);
    if (saved && (!before || before.position !== saved.position || before.json !== saved.json)) {
      changes.upserts.push(entry);
    }
  }

  if (previous) {
    for (const id of previous.keys()) {
      if (!current.has(id)) changes.deletedIds.push(id);
    }
  }

  return changes;
}

/**
 * Importe la photo dans des tables vides. Renvoie faux si une autre instance a
 * déjà importé : dans ce cas la base fait foi, pas le fichier local.
 */
export async function importAppData(pool: Pool, snapshot: AppDataSnapshot): Promise<boolean> {
  return inTransaction(pool, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock($1::bigint)', [IMPORT_LOCK_KEY]);

    const existing = await client.query(
      `SELECT EXISTS (SELECT 1 FROM app_vehicles)
           OR EXISTS (SELECT 1 FROM app_conversations)
           OR EXISTS (SELECT 1 FROM app_messages)
           OR EXISTS (SELECT 1 FROM app_faqs) AS present`
    );
    if (existing.rows[0]?.present) return false;

    const { changes } = diffAppData(null, snapshot);
    if (changes) await writeChanges(client, changes);
    return true;
  });
}

/** Écrit uniquement les lignes modifiées, dans une transaction. */
export async function writeAppDataChanges(pool: Pool, changes: AppDataChanges): Promise<void> {
  await inTransaction(pool, (client) => writeChanges(client, changes));
}

async function inTransaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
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

async function writeChanges(client: PoolClient, changes: AppDataChanges): Promise<void> {
  await writeRows(client, TABLES.vehicles, changes.vehicles);
  await writeRows(client, TABLES.conversations, changes.conversations);
  await writeRows(client, TABLES.faqs, changes.faqs);
  await writeMessages(client, changes.messages);
  for (const [name, collection] of Object.entries(changes.records)) {
    await writeRecords(client, name, collection);
  }
}

/** Écrit les lignes fournies et supprime celles que le processus a retirées. */
async function writeRows(
  client: PoolClient,
  table: string,
  changes: CollectionChanges<{ id: string }>
): Promise<void> {
  for (const { row, position } of changes.upserts) {
    await client.query(
      `INSERT INTO ${table} (id, position, data, updated_at)
       VALUES ($1, $2, $3::jsonb, now())
       ON CONFLICT (id) DO UPDATE SET
         position = EXCLUDED.position,
         data = EXCLUDED.data,
         updated_at = now()`,
      [row.id, position, JSON.stringify(row)]
    );
  }
  if (changes.deletedIds.length > 0) {
    await client.query(`DELETE FROM ${table} WHERE id = ANY($1::text[])`, [changes.deletedIds]);
  }
}

async function writeRecords(
  client: PoolClient,
  collection: string,
  changes: CollectionChanges<{ id: string }>
): Promise<void> {
  for (const { row, position } of changes.upserts) {
    await client.query(
      `INSERT INTO app_records (collection, id, position, data, updated_at)
       VALUES ($1, $2, $3, $4::jsonb, now())
       ON CONFLICT (collection, id) DO UPDATE SET
         position = EXCLUDED.position,
         data = EXCLUDED.data,
         updated_at = now()`,
      [collection, row.id, position, JSON.stringify(row)]
    );
  }
  if (changes.deletedIds.length > 0) {
    await client.query('DELETE FROM app_records WHERE collection = $1 AND id = ANY($2::text[])', [
      collection,
      changes.deletedIds,
    ]);
  }
}

async function writeMessages(
  client: PoolClient,
  changes: CollectionChanges<ChatMessage>
): Promise<void> {
  for (const { row, position } of changes.upserts) {
    await client.query(
      `INSERT INTO app_messages (id, conversation_id, position, data, updated_at)
       VALUES ($1, $2, $3, $4::jsonb, now())
       ON CONFLICT (id) DO UPDATE SET
         conversation_id = EXCLUDED.conversation_id,
         position = EXCLUDED.position,
         data = EXCLUDED.data,
         updated_at = now()`,
      [row.id, row.conversationId, position, JSON.stringify(row)]
    );
  }
  if (changes.deletedIds.length > 0) {
    await client.query('DELETE FROM app_messages WHERE id = ANY($1::text[])', [
      changes.deletedIds,
    ]);
  }
}
