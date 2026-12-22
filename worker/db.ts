/**
 * Accès PostgreSQL (Supabase) via Hyperdrive.
 *
 * Une connexion `pg` par requête (Hyperdrive s'occupe du regroupement côté
 * Cloudflare) enveloppée dans une petite interface proche de D1 : le code des
 * routes garde `prepare().bind().all()/first()/run()`, `batch()` et `exec()`.
 * Les requêtes SQL sont écrites avec des `?` et converties en `$1, $2, ...`.
 */
import { Client } from 'pg';

export interface PgResult {
  rows: Row[];
  rowCount: number | null;
  command?: string;
}

type Row = Record<string, unknown>;

export interface PgClientLike {
  query(text: string, params?: unknown[]): Promise<PgResult>;
  release(): void;
}

/** Objet compatible `pool` pg pour Better Auth (dialecte PostgreSQL). */
export interface PgPoolLike {
  query(text: string, params?: unknown[]): Promise<PgResult>;
  connect(): Promise<PgClientLike>;
  end(): Promise<void>;
}

export interface PgStatement {
  bind(...values: unknown[]): PgStatement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ success: true }>;
}

export interface PgDatabase {
  prepare(query: string): PgStatement;
  batch<T = unknown>(statements: PgStatement[]): Promise<Array<{ results: T[] }>>;
  exec(query: string): Promise<unknown>;
  /** Pour Better Auth : seul `query` et `connect` doivent être visibles (pas batch/exec/prepare). */
  pool: PgPoolLike;
  close(): Promise<void>;
}

/**
 * `?` et `?1` deviennent `$1`, `$2`, ... pour PostgreSQL.
 * Les chaînes, identifiants entre guillemets et commentaires sont laissés tels quels.
 */
function toPgSql(sql: string): string {
  let next = 0;
  let out = '';
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    if (ch === "'" || ch === '"') {
      const quote = ch;
      out += ch;
      i += 1;
      while (i < sql.length) {
        out += sql[i];
        if (sql[i] === quote) {
          if (sql[i + 1] === quote) {
            out += sql[i + 1];
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }
    if (ch === '-' && sql[i + 1] === '-') {
      const end = sql.indexOf('\n', i);
      if (end === -1) {
        out += sql.slice(i);
        break;
      }
      out += sql.slice(i, end + 1);
      i = end + 1;
      continue;
    }
    if (ch === '/' && sql[i + 1] === '*') {
      const end = sql.indexOf('*/', i + 2);
      if (end === -1) {
        out += sql.slice(i);
        break;
      }
      out += sql.slice(i, end + 2);
      i = end + 2;
      continue;
    }
    if (ch === '?') {
      const digits = /^\d+/.exec(sql.slice(i + 1));
      if (digits) {
        out += `$${digits[0]}`;
        i += 1 + digits[0].length;
      } else {
        next += 1;
        out += `$${next}`;
        i += 1;
      }
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

/** D1 renvoie du texte pour les JSON et des octets pour les BLOB : on aligne pg. */
function normalizeValue(value: unknown): unknown {
  if (ArrayBuffer.isView(value)) {
    const view = value as Uint8Array;
    return new Uint8Array(view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength));
  }
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === 'object') return JSON.stringify(value);
  return value;
}

function normalizeRows(rows: Row[]): Row[] {
  return rows.map((row) => {
    const out: Row = {};
    for (const key of Object.keys(row)) out[key] = normalizeValue(row[key]);
    return out;
  });
}

export function createPgDatabase(connectionString: string): PgDatabase {
  // En local, la chaîne pointe directement sur Supabase : TLS requis.
  // Avec Hyperdrive en production, le certificat est géré par Cloudflare.
  const needsSsl = /supabase\.(co|com)|sslmode=require/i.test(connectionString);
  const client = new Client({
    connectionString,
    ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
  });
  let connecting: Promise<void> | null = null;
  let closed = false;
  const ready = (): Promise<void> => {
    if (closed) return Promise.reject(new Error('Connexion PostgreSQL fermée.'));
    connecting ??= client.connect();
    return connecting;
  };

  const rawQuery = async (text: string, params?: unknown[]): Promise<PgResult> => {
    await ready();
    const result = await client.query(text, params);
    return { rows: result.rows as Row[], rowCount: result.rowCount, command: result.command };
  };

  const runQuery = async (text: string, params?: unknown[]): Promise<PgResult> => {
    const result = await rawQuery(toPgSql(text), params);
    return { ...result, rows: normalizeRows(result.rows) };
  };

  const pool: PgPoolLike = {
    query: rawQuery,
    connect: async () => {
      await ready();
      return { query: rawQuery, release: () => undefined };
    },
    end: async () => undefined,
  };

  const prepare = (sql: string): PgStatement => {
    let values: unknown[] = [];
    const statement: PgStatement = {
      bind(...next: unknown[]) {
        values = next;
        return statement;
      },
      async all<T>() {
        const result = await runQuery(sql, values);
        return { results: result.rows as T[] };
      },
      async first<T>() {
        const result = await runQuery(sql, values);
        return (result.rows[0] as T | undefined) ?? null;
      },
      async run() {
        await runQuery(sql, values);
        return { success: true as const };
      },
    };
    return statement;
  };

  return {
    prepare,
    async batch<T>(statements: PgStatement[]) {
      await ready();
      const results: Array<{ results: T[] }> = [];
      await client.query('BEGIN');
      try {
        for (const statement of statements) {
          results.push(await statement.all<T>());
        }
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw error;
      }
      return results;
    },
    async exec(query: string) {
      await ready();
      await client.query(query);
      return { success: true };
    },
    pool,
    async close() {
      if (closed) return;
      closed = true;
      try {
        await connecting;
      } catch {
        /* connexion jamais établie */
      }
      await client.end().catch(() => undefined);
    },
  };
}
