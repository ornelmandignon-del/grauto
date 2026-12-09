/**
 * Crée le schéma d'authentification avec l'API de migration de Better Auth,
 * garantissant des colonnes exactement conformes à la version installée.
 *
 * Sécurité : refuse de s'exécuter si l'une des tables contient des données.
 *
 * Usage : node node_modules/tsx/dist/cli.mjs scripts/migrate-auth.ts
 */
import { getMigrations } from 'better-auth/db/migration';
import { auth, pool } from '../auth';

if (!auth || !pool) {
  console.error('Better Auth non configuré : vérifiez DATABASE_URL et BETTER_AUTH_SECRET.');
  process.exit(1);
}

const tables = ['account_favorites', 'account', 'session', 'verification', 'user'];

for (const table of tables) {
  try {
    const { rows } = await pool.query<{ n: number }>(`select count(*)::int as n from "${table}"`);
    const count = rows[0]?.n ?? 0;
    console.log(`${table.padEnd(18)} ${count} ligne(s)`);
    if (count > 0) {
      console.error(`\nTable "${table}" non vide : migration interrompue pour ne rien détruire.`);
      process.exit(1);
    }
  } catch {
    console.log(`${table.padEnd(18)} absente`);
  }
}

for (const table of tables) {
  await pool.query(`drop table if exists "${table}" cascade`);
}
console.log('\nAnciennes tables supprimées.');

const { runMigrations } = await getMigrations(auth.options);
await runMigrations();
console.log('Schéma Better Auth créé.');

await pool.query(
  `create table if not exists account_favorites (
     user_id      text primary key references "user"(id) on delete cascade,
     favorite_ids jsonb not null default '[]'::jsonb,
     updated_at   timestamptz not null default now()
   )`
);
console.log('Table account_favorites créée.');

const { rows } = await pool.query<{ table_name: string }>(
  `select table_name from information_schema.tables
    where table_schema = 'public' order by table_name`
);
console.log(`Tables présentes : ${rows.map((row) => row.table_name).join(', ')}`);

await pool.end();
