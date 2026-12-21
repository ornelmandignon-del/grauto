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

// D1 limite chaque requete SQL a 100 Ko : une ligne par INSERT, et les photos
// (jusqu'a 245 Ko) sont decoupees en blocs de 24 Ko.
const MEDIA_CHUNK = 24 * 1024;

const sqlText = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);

function sqlValue(value, udtName, sqlType) {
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

function writeSql(name, lines) {
  const file = path.join(outDir, name);
  fs.writeFileSync(file, lines.join('\n') + '\n', 'utf8');
  return fs.statSync(file).size;
}

/** Photos : metadonnees dans app_media (data vide), contenu dans app_media_chunks. */
function writeMedia(rows) {
  const metaLines = [];
  const chunkLines = [];
  for (const row of rows) {
    const bin = Buffer.from(String(row.data || ''), 'base64');
    const createdAt = row.created_at ? sqlText(row.created_at) : 'CURRENT_TIMESTAMP';
    metaLines.push(
      `INSERT INTO app_media (id, mime, byte_size, data, created_at) VALUES (${sqlText(row.id)}, ${sqlText(row.mime)}, ${Number(row.byte_size)}, X'', ${createdAt});`
    );
    for (let i = 0, index = 0; i < bin.length; i += MEDIA_CHUNK, index++) {
      const hex = bin.subarray(i, i + MEDIA_CHUNK).toString('hex');
      chunkLines.push(
        `INSERT INTO app_media_chunks (id, chunk_index, data) VALUES (${sqlText(row.id)}, ${index}, X'${hex}');`
      );
    }
  }
  const metaBytes = writeSql('app_media.sql', metaLines);
  const chunkBytes = writeSql('app_media_chunks.sql', chunkLines);
  console.log(`- app_media: ${rows.length} ligne(s), ${(metaBytes / 1024).toFixed(0)} Ko`);
  console.log(`- app_media_chunks: ${chunkLines.length} bloc(s), ${(chunkBytes / 1024).toFixed(0)} Ko`);
  return [
    { table: 'app_media', rows: rows.length, bytes: metaBytes },
    { table: 'app_media_chunks', rows: chunkLines.length, bytes: chunkBytes },
  ];
}

fs.mkdirSync(outDir, { recursive: true });
const manifest = [];

for (const table of TABLES) {
  const data = dump.tables?.[table];
  if (!data) {
    console.log(`- ${table}: absent de la sauvegarde, ignore`);
    continue;
  }
  if (table === 'app_media') {
    manifest.push(...writeMedia(data.rows));
    continue;
  }

  const colSql = data.columns.map((c) => `"${c.name}"`).join(', ');
  const lines = data.rows.map((row) => {
    const values = data.columns.map((c) => sqlValue(row[c.name], c.udt_name, c.sql_type));
    return `INSERT INTO "${table}" (${colSql}) VALUES (${values.join(', ')});`;
  });
  const bytes = writeSql(`${table}.sql`, lines);
  manifest.push({ table, rows: data.rows.length, bytes });
  console.log(`- ${table}: ${data.rows.length} ligne(s), ${(bytes / 1024).toFixed(0)} Ko`);
}

fs.writeFileSync(
  path.join(outDir, 'manifest.json'),
  JSON.stringify({ source: path.basename(backupPath), createdAt: dump.createdAt, tables: manifest }, null, 2)
);
console.log(`Sauvegarde lue : ${path.basename(backupPath)}`);
console.log(`Fichiers SQL ecrits dans ${outDir}`);
