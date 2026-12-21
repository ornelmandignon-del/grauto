/**
 * Convertit une sauvegarde JSON GRAUTOMOBILE (backups/grauto-backup-*.json.gz)
 * en fichiers SQL d'import pour D1.
 *
 * Usage :
 *   node scripts/export-d1-import.mjs [fichier.json.gz] [dossier_sortie]
 *
 * Par defaut : derniere sauvegarde de backups/, sortie dans .d1-import/.
 * Aucun acces reseau : le script lit seulement la sauvegarde locale.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backupDir = path.join(projectRoot, 'backups');

function latestBackup() {
  const files = fs
    .readdirSync(backupDir)
    .filter((name) => /^grauto-backup-.*\.json\.gz$/.test(name))
    .sort()
    .reverse();
  if (!files.length) throw new Error('Aucune sauvegarde dans backups/.');
  return path.join(backupDir, files[0]);
}

const backupPath = process.argv[2] ? path.resolve(projectRoot, process.argv[2]) : latestBackup();
const outDir = path.resolve(projectRoot, process.argv[3] || '.d1-import');

const dump = JSON.parse(zlib.gunzipSync(fs.readFileSync(backupPath)).toString('utf8'));
if (dump.format !== 'grauto-backup/1') throw new Error('Format de sauvegarde inconnu : ' + dump.format);

const TABLES = [
  'user',
  'session',
  'account',
  'verification',
  'account_favorites',
  'app_vehicles',
  'app_conversations',
  'app_messages',
  'app_faqs',
  'app_records',
  'app_media',
  'app_rate_limits',
];

const sqlText = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);

function sqlValue(value, udtName, sqlType, columnName) {
  if (value === null || value === undefined) return 'NULL';
  if (udtName === 'bytea') {
    // Le dump stocke deja les photos en base64.
    const hex = Buffer.from(String(value), 'base64').toString('hex');
    return `X'${hex}'`;
  }
  if (sqlType === 'boolean') return value ? '1' : '0';
  if (sqlType === 'integer' || sqlType === 'bigint' || sqlType === 'smallint') return String(Number(value));
  if (udtName === 'jsonb' || udtName === 'json' || typeof value === 'object') {
    return sqlText(typeof value === 'string' ? value : JSON.stringify(value));
  }
  return sqlText(value);
}

fs.mkdirSync(outDir, { recursive: true });
const manifest = [];

for (const table of TABLES) {
  const data = dump.tables?.[table];
  if (!data) {
    console.log(`- ${table}: absent de la sauvegarde, ignore`);
    continue;
  }
  const columns = data.columns;
  const colSql = columns.map((c) => `"${c.name}"`).join(', ');
  const lines = [];
  let batch = [];
  const flush = () => {
    if (batch.length) {
      lines.push(`INSERT INTO "${table}" (${colSql}) VALUES\n${batch.join(',\n')};`);
      batch = [];
    }
  };
  for (const row of data.rows) {
    const values = columns.map((c) => sqlValue(row[c.name], c.udt_name, c.sql_type, c.name));
    batch.push(`(${values.join(', ')})`);
    // Une ligne par INSERT : D1 limite chaque requete SQL a 100 Ko.
    if (batch.length >= 1) flush();
  }
  flush();
  const file = path.join(outDir, `${table}.sql`);
  fs.writeFileSync(file, lines.join('\n') + '\n', 'utf8');
  manifest.push({ table, rows: data.rows.length, bytes: fs.statSync(file).size });
  console.log(`- ${table}: ${data.rows.length} ligne(s), ${(fs.statSync(file).size / 1024).toFixed(0)} Ko`);

  // Photos : la colonne data reste vide, le contenu binaire part dans
  // app_media_chunks par blocs de 24 Ko (limite de 100 Ko par requete D1).
  if (table === 'app_media') {
    const CHUNK = 24 * 1024;
    const metaLines = [];
    const chunkLines = [];
    let chunkCount = 0;
    for (const row of data.rows) {
      const bin = Buffer.from(String(row.data || ''), 'base64');
      const createdAt = row.created_at ? sqlText(row.created_at) : 'CURRENT_TIMESTAMP';
      metaLines.push(
        `INSERT INTO app_media (id, mime, byte_size, data, created_at) VALUES (${sqlText(row.id)}, ${sqlText(row.mime)}, ${Number(row.byte_size)}, X'', ${createdAt});`
      );
      for (let i = 0, index = 0; i < bin.length; i += CHUNK, index++) {
        const hex = bin.subarray(i, i + CHUNK).toString('hex');
        chunkLines.push(
          `INSERT INTO app_media_chunks (id, chunk_index, data) VALUES (${sqlText(row.id)}, ${index}, X'${hex}');`
        );
        chunkCount++;
      }
    }
    fs.writeFileSync(path.join(outDir, 'app_media.sql'), metaLines.join('\n') + '\n', 'utf8');
    fs.writeFileSync(path.join(outDir, 'app_media_chunks.sql'), chunkLines.join('\n') + '\n', 'utf8');
    console.log(`- app_media_chunks: ${chunkCount} bloc(s), ${(fs.statSync(path.join(outDir, 'app_media_chunks.sql')).size / 1024).toFixed(0)} Ko`);
  }
}

fs.writeFileSync(
  path.join(outDir, 'manifest.json'),
  JSON.stringify({ source: path.basename(backupPath), createdAt: dump.createdAt, tables: manifest }, null, 2)
);
console.log(`Sauvegarde lue : ${path.basename(backupPath)}`);
console.log(`Fichiers SQL ecrits dans ${outDir}`);
