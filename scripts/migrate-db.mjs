/**
 * Applique `db/schema.sql` sur la base Neon (DATABASE_URL du .env).
 *
 * Idempotent : le script utilise `CREATE TABLE IF NOT EXISTS`, il complète donc
 * la migration Better Auth (qui crée les tables d'authentification) en ajoutant
 * `account_favorites`.
 *
 * Usage : node scripts/migrate-db.mjs
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from '@neondatabase/serverless';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const schemaPath = path.join(projectRoot, 'db', 'schema.sql');
const connectionString = (process.env.DATABASE_URL || '').trim();

if (!connectionString) {
  console.error('DATABASE_URL absent : renseignez .env (npm run setup:neon).');
  process.exit(1);
}

const sql = fs.readFileSync(schemaPath, 'utf-8')
  // Retire les commentaires de ligne pour ne garder que les instructions.
  .split(/\r?\n/)
  .filter((line) => !line.trim().startsWith('--'))
  .join('\n');

const statements = sql
  .split(';')
  .map((statement) => statement.trim())
  .filter(Boolean);

const pool = new Pool({ connectionString });

try {
  for (const statement of statements) {
    await pool.query(statement);
  }

  const { rows } = await pool.query(
    `select table_name from information_schema.tables
      where table_schema = 'public' order by table_name`
  );

  console.log(`Schéma appliqué (${statements.length} instructions).`);
  console.log(`Tables présentes : ${rows.map((row) => row.table_name).join(', ')}`);
} catch (error) {
  console.error('Échec de la migration :', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
