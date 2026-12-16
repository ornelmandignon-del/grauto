/**
 * Restaure une sauvegarde produite par `scripts/backup-db.mjs`.
 *
 * Deux modes :
 *   --test   restaure dans un schéma temporaire (`grauto_restore_test`), compare
 *            le nombre de lignes avec la sauvegarde, puis supprime le schéma.
 *            La base réelle n'est jamais modifiée. C'est le mode à utiliser
 *            pour vérifier régulièrement que les sauvegardes sont utilisables.
 *   (défaut) restaure dans le schéma `public` de la base courante. Demande
 *            `--yes` pour confirmer. Les lignes sont ajoutées ou mises à jour
 *            (clé primaire) ; aucune ligne existante n'est supprimée.
 *
 * Usage :
 *   node scripts/restore-db.mjs --test backups/grauto-backup-XXXX.json.gz
 *   node scripts/restore-db.mjs --yes backups/grauto-backup-XXXX.json.gz
 *   node scripts/restore-db.mjs --test --file=backups/xxx.json.gz --schema=autre_schema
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
const isTest = args.includes('--test');
const confirmed = args.includes('--yes');
const option = (name) => {
  const found = args.find((arg) => arg.startsWith(`--${name}=`));
  return found ? found.slice(name.length + 3) : null;
};
const positional = args.filter((arg) => !arg.startsWith('--'));

let fileArg = option('file') || positional[0];
if (fileArg && !path.isAbsolute(fileArg)) {
  // On accepte un chemin depuis le dossier courant ou depuis la racine du projet.
  fileArg = fs.existsSync(fileArg) ? path.resolve(fileArg) : path.join(projectRoot, fileArg);
}
if (!fileArg) {
  console.error(
    'Fichier de sauvegarde manquant. Exemple : node scripts/restore-db.mjs --test backups/grauto-backup-XXXX.json.gz'
  );
  process.exit(1);
}
if (!isTest && !confirmed) {
  console.error(
    'La restauration réelle modifie la base courante. Relancez avec --yes pour confirmer, ou utilisez --test.'
  );
  process.exit(1);
}

const schema = isTest ? option('schema') || 'grauto_restore_test' : 'public';
if (!/^[a-z_][a-z0-9_]*$/.test(schema)) {
  console.error('Nom de schéma invalide (lettres minuscules, chiffres, underscore uniquement).');
  process.exit(1);
}

/** Identifiant SQL entre guillemets (échappe les guillemets internes). */
const q = (identifier) => `"${String(identifier).replace(/"/g, '""')}"`;

/** Placeholder d'une valeur selon le type de la colonne. */
function placeholder(column, index) {
  if (column.udt_name === 'bytea') return `decode($${index}, 'base64')::bytea`;
  if (column.udt_name === 'jsonb') return `$${index}::jsonb`;
  if (column.udt_name === 'json') return `$${index}::json`;
  return `$${index}`;
}

/** Valeur à passer au pilote selon le type de la colonne. */
function paramValue(column, value) {
  if (value === null || value === undefined) return null;
  if (column.udt_name === 'jsonb' || column.udt_name === 'json') return JSON.stringify(value);
  if (column.udt_name === 'bytea') {
    // Ancien format possible : chaîne hexadécimale « \x... ».
    if (typeof value === 'string' && value.startsWith('\\x')) {
      return Buffer.from(value.slice(2), 'hex').toString('base64');
    }
    return value;
  }
  return value;
}

function readBackup(file) {
  const raw = fs.readFileSync(file);
  const isGzip = raw.length > 2 && raw[0] === 0x1f && raw[1] === 0x8b;
  const json = isGzip ? zlib.gunzipSync(raw).toString('utf-8') : raw.toString('utf-8');
  const dump = JSON.parse(json);
  if (!dump || dump.format !== 'grauto-backup/1' || typeof dump.tables !== 'object') {
    throw new Error('Format de sauvegarde non reconnu.');
  }
  return dump;
}

/** Ordre des tables : parents avant enfants (clés étrangères). */
async function orderTables(pool, dumpTables) {
  const { rows } = await pool.query(
    `SELECT child.relname AS child, parent.relname AS parent
       FROM pg_constraint con
       JOIN pg_class child ON child.oid = con.conrelid
       JOIN pg_class parent ON parent.oid = con.confrelid
       JOIN pg_namespace n ON n.oid = child.relnamespace
      WHERE con.contype = 'f' AND n.nspname = 'public'
        AND child.relname <> parent.relname`
  );
  const parents = new Map();
  for (const row of rows) {
    if (dumpTables[row.child] && dumpTables[row.parent]) {
      if (!parents.has(row.child)) parents.set(row.child, new Set());
      parents.get(row.child).add(row.parent);
    }
  }
  const ordered = [];
  const visited = new Set();
  const visit = (name, stack = new Set()) => {
    if (visited.has(name) || stack.has(name)) return;
    stack.add(name);
    for (const parent of parents.get(name) || []) visit(parent, stack);
    stack.delete(name);
    visited.add(name);
    ordered.push(name);
  };
  for (const name of Object.keys(dumpTables).sort()) visit(name);
  return ordered;
}

async function tableExists(pool, schemaName, table) {
  const { rows } = await pool.query(
    `SELECT 1 FROM information_schema.tables WHERE table_schema = $1 AND table_name = $2`,
    [schemaName, table]
  );
  return rows.length > 0;
}

async function createTable(pool, schemaName, table, definition) {
  const columnDefs = definition.columns.map((column) => `${q(column.name)} ${column.sql_type}`);
  if (definition.primaryKey && definition.primaryKey.length > 0) {
    columnDefs.push(`PRIMARY KEY (${definition.primaryKey.map(q).join(', ')})`);
  }
  await pool.query(
    `CREATE TABLE ${q(schemaName)}.${q(table)} (${columnDefs.join(', ')})`
  );
}

async function insertRows(pool, schemaName, table, definition) {
  const { columns, primaryKey, rows } = definition;
  if (rows.length === 0) return 0;

  const columnList = columns.map((column) => q(column.name)).join(', ');
  const conflict =
    schemaName === 'public' && primaryKey && primaryKey.length > 0
      ? ` ON CONFLICT (${primaryKey.map(q).join(', ')}) DO UPDATE SET ${columns
          .filter((column) => !primaryKey.includes(column.name))
          .map((column) => `${q(column.name)} = EXCLUDED.${q(column.name)}`)
          .join(', ') || `${q(primaryKey[0])} = EXCLUDED.${q(primaryKey[0])}`}`
      : schemaName === 'public'
        ? ' ON CONFLICT DO NOTHING'
        : '';

  const CHUNK = 25;
  let inserted = 0;
  for (let start = 0; start < rows.length; start += CHUNK) {
    const chunk = rows.slice(start, start + CHUNK);
    const params = [];
    const valuesSql = chunk.map((row) => {
      const cells = columns.map((column) => {
        params.push(paramValue(column, row[column.name]));
        return placeholder(column, params.length);
      });
      return `(${cells.join(', ')})`;
    });
    await pool.query(
      `INSERT INTO ${q(schemaName)}.${q(table)} (${columnList}) VALUES ${valuesSql.join(', ')}${conflict}`,
      params
    );
    inserted += chunk.length;
  }
  return inserted;
}

const pool = new Pool({ connectionString });
let exitCode = 0;

try {
  const dump = readBackup(fileArg);
  const tables = await orderTables(pool, dump.tables);

  if (isTest) {
    await pool.query(`DROP SCHEMA IF EXISTS ${q(schema)} CASCADE`);
    await pool.query(`CREATE SCHEMA ${q(schema)}`);
  }

  let totalRows = 0;
  for (const table of tables) {
    const definition = dump.tables[table];
    if (!definition || !Array.isArray(definition.columns) || !Array.isArray(definition.rows)) {
      throw new Error(`Table « ${table} » invalide dans la sauvegarde.`);
    }
    if (!(await tableExists(pool, schema, table))) {
      if (!isTest && schema === 'public') {
        // En réel, les tables existent déjà (schéma db/schema.sql) ; on refuse
        // plutôt que de créer une table incomplète sans index ni contraintes.
        throw new Error(`Table « ${table} » absente de la base cible.`);
      }
      await createTable(pool, schema, table, definition);
    }
    const inserted = await insertRows(pool, schema, table, definition);
    totalRows += inserted;
    console.log(`[restore] ${table}: ${inserted} ligne(s) restaurée(s) (sauvegarde: ${definition.rows.length})`);
  }

  if (isTest) {
    // Contrôle : chaque table du schéma temporaire a le même nombre de lignes
    // que dans la sauvegarde.
    let ok = true;
    for (const table of tables) {
      const { rows } = await pool.query(`SELECT count(*)::int AS n FROM ${q(schema)}.${q(table)}`);
      const expected = dump.tables[table].rows.length;
      const actual = rows[0].n;
      if (actual !== expected) {
        ok = false;
        console.error(`[restore] ÉCART ${table}: attendu=${expected}, obtenu=${actual}`);
      }
    }
    await pool.query(`DROP SCHEMA IF EXISTS ${q(schema)} CASCADE`);
    console.log(`[restore] Test ${ok ? 'RÉUSSI' : 'ÉCHOUÉ'} : ${tables.length} table(s), ${totalRows} ligne(s) vérifiée(s), date sauvegarde=${dump.createdAt}.`);
    if (!ok) exitCode = 1;
  } else {
    console.log(`[restore] Restauration terminée : ${tables.length} table(s), ${totalRows} ligne(s).`);
  }
} catch (error) {
  console.error('[restore] Échec :', error instanceof Error ? error.message : error);
  exitCode = 1;
  if (isTest) {
    try {
      await pool.query(`DROP SCHEMA IF EXISTS ${q(schema)} CASCADE`);
    } catch {
      /* nettoyage au mieux */
    }
  }
} finally {
  await pool.end();
  process.exitCode = exitCode;
}
