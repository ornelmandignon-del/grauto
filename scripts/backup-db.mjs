/**
 * Sauvegarde de la base PostgreSQL (Neon) dans un fichier compressé.
 *
 * Le pilote Neon n'ouvre pas de connexion classique : `pg_dump` ne peut donc
 * pas être utilisé. Ce script lit chaque table du schéma `public`, avec ses
 * colonnes et leur type SQL, et écrit tout dans `backups/grauto-backup-*.json.gz`.
 * Le fichier contient aussi le schéma des tables, pour que la restauration
 * puisse recréer les tables si besoin.
 *
 * Les photos (colonnes BYTEA) sont écrites en base64 dans le JSON.
 * Aucune donnée sensible n'est affichée : seul le nombre de lignes est montré.
 *
 * Usage :
 *   node scripts/backup-db.mjs            (garde 14 fichiers par défaut)
 *   node scripts/backup-db.mjs --keep=30
 *   node scripts/backup-db.mjs --out=chemin/vers/dossier
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Pool } from '@neondatabase/serverless';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const connectionString = (process.env.DATABASE_URL || '').trim();

if (!connectionString) {
  console.error('DATABASE_URL absent : renseignez .env.');
  process.exit(1);
}

const args = process.argv.slice(2);
const argValue = (name, fallback) => {
  const found = args.find((arg) => arg.startsWith(`--${name}=`));
  return found ? found.slice(name.length + 3) : fallback;
};
const keep = Math.max(1, Number(argValue('keep', '14')) || 14);
const outDir = path.resolve(projectRoot, argValue('out', 'backups'));

const pool = new Pool({ connectionString });

/** Liste des tables du schéma public. */
async function listTables() {
  const { rows } = await pool.query(
    `SELECT table_name
       FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name`
  );
  return rows.map((row) => row.table_name);
}

/** Colonnes d'une table, dans l'ordre, avec leur type SQL exact. */
async function listColumns(table) {
  const { rows } = await pool.query(
    `SELECT a.attname AS name,
            format_type(a.atttypid, a.atttypmod) AS sql_type,
            t.typname AS udt_name
       FROM pg_attribute a
       JOIN pg_class c ON c.oid = a.attrelid
       JOIN pg_namespace n ON n.oid = c.relnamespace
       JOIN pg_type t ON t.oid = a.atttypid
      WHERE n.nspname = 'public' AND c.relname = $1
        AND a.attnum > 0 AND NOT a.attisdropped
      ORDER BY a.attnum`,
    [table]
  );
  return rows;
}

/** Colonnes de la clé primaire d'une table. */
async function listPrimaryKey(table) {
  const { rows } = await pool.query(
    `SELECT a.attname AS name
       FROM pg_index i
       JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
      WHERE i.indrelid = $1::regclass AND i.indisprimary
      ORDER BY array_position(i.indkey, a.attnum)`,
    [`public."${table}"`]
  );
  return rows.map((row) => row.name);
}

/** Clés étrangères : table enfant -> tables parentes (pour l'ordre de restauration). */
async function listForeignKeys() {
  const { rows } = await pool.query(
    `SELECT child.relname AS child, parent.relname AS parent
       FROM pg_constraint con
       JOIN pg_class child ON child.oid = con.conrelid
       JOIN pg_class parent ON parent.oid = con.confrelid
       JOIN pg_namespace n ON n.oid = child.relnamespace
      WHERE con.contype = 'f' AND n.nspname = 'public' AND child.relname <> parent.relname`
  );
  return rows;
}

/** Valeurs simples pour JSON : bigint -> chaîne, bytea -> base64 via SQL. */
function normalizeValue(value) {
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Uint8Array) return Buffer.from(value).toString('base64');
  return value;
}

async function dumpTable(table) {
  const columns = await listColumns(table);
  const primaryKey = await listPrimaryKey(table);
  const selects = columns.map((column) =>
    column.udt_name === 'bytea'
      ? `encode("${column.name}", 'base64') AS "${column.name}"`
      : `"${column.name}"`
  );
  const orderBy = primaryKey.length
    ? ` ORDER BY ${primaryKey.map((name) => `"${name}"`).join(', ')}`
    : '';
  const { rows } = await pool.query(
    `SELECT ${selects.join(', ')} FROM "public"."${table}"${orderBy}`
  );

  const cleanRows = rows.map((row) => {
    const out = {};
    for (const column of columns) out[column.name] = normalizeValue(row[column.name]);
    return out;
  });

  return { columns, primaryKey, rows: cleanRows };
}

function isoTimestamp(date = new Date()) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
}

function fileNameFor(date = new Date()) {
  // 20261216-031500
  const pad = (n) => String(n).padStart(2, '0');
  return `grauto-backup-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(
    date.getHours()
  )}${pad(date.getMinutes())}${pad(date.getSeconds())}.json.gz`;
}

/** Garde les `keep` fichiers les plus récents et supprime les autres. */
function pruneBackups(dir, keepCount) {
  const files = fs
    .readdirSync(dir)
    .filter((name) => /^grauto-backup-.*\.json\.gz$/.test(name))
    .sort()
    .reverse();
  const removed = files.slice(keepCount);
  for (const name of removed) fs.rmSync(path.join(dir, name), { force: true });
  return removed.length;
}

try {
  const tables = await listTables();
  if (tables.length === 0) {
    throw new Error('Aucune table trouvée dans le schéma public.');
  }

  const dump = {
    format: 'grauto-backup/1',
    createdAt: new Date().toISOString(),
    tables: {},
  };
  const counts = [];
  for (const table of tables) {
    const data = await dumpTable(table);
    dump.tables[table] = data;
    counts.push(`${table}=${data.rows.length}`);
  }

  const payload = JSON.stringify(dump);
  const compressed = zlib.gzipSync(Buffer.from(payload, 'utf-8'), { level: 9 });

  fs.mkdirSync(outDir, { recursive: true });
  const target = path.join(outDir, fileNameFor());
  // Écriture atomique : fichier temporaire puis renommage, pour ne jamais
  // laisser une sauvegarde tronquée si le script est interrompu.
  const tempPath = `${target}.tmp`;
  fs.writeFileSync(tempPath, compressed);
  fs.renameSync(tempPath, target);

  const removed = pruneBackups(outDir, keep);
  console.log(`[backup] ${new Date().toISOString()} sauvegarde écrite : ${target}`);
  console.log(`[backup] ${counts.join(', ')}`);
  console.log(`[backup] taille=${compressed.length} octets, anciennes supprimées=${removed}`);
} catch (error) {
  console.error('[backup] Échec :', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
