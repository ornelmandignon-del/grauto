/**
 * Prépare le fichier `.env` (jamais commité) pour Neon + Better Auth.
 *
 * - Récupère la chaîne de connexion via le CLI Neon et l'écrit dans `.env`
 *   SANS jamais l'afficher (seul l'hôte est montré, masqué).
 * - Génère BETTER_AUTH_SECRET s'il est absent.
 * - Préserve les clés déjà présentes dans `.env`.
 *
 * Usage : node scripts/setup-neon-env.mjs [--project-id <id>]
 */
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envPath = path.join(projectRoot, '.env');

const projectIdArg = process.argv.indexOf('--project-id');
const projectId = projectIdArg !== -1 ? process.argv[projectIdArg + 1] : 'shiny-rice-92819647';

function readEnv() {
  if (!fs.existsSync(envPath)) return new Map();
  const entries = new Map();
  for (const line of fs.readFileSync(envPath, 'utf-8').split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line);
    if (match) entries.set(match[1], match[2]);
  }
  return entries;
}

const existing = readEnv();
let databaseUrl = existing.get('DATABASE_URL') || '';

if (!databaseUrl) {
  try {
    const output = execFileSync(
      'neon',
      ['connection-string', '--profile', 'main', '--project-id', projectId, '--pooled'],
      { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' }
    );
    databaseUrl = output.trim().split(/\r?\n/).filter(Boolean).pop() || '';
  } catch (error) {
    console.error('Impossible de récupérer la chaîne de connexion Neon.');
    console.error(String(error.stderr || error.message).slice(0, 400));
    process.exit(1);
  }
}

if (!/^postgres(ql)?:\/\//.test(databaseUrl)) {
  console.error('La chaîne de connexion récupérée est invalide.');
  process.exit(1);
}

const secret = existing.get('BETTER_AUTH_SECRET') || crypto.randomBytes(32).toString('base64url');
const baseUrl = existing.get('BETTER_AUTH_URL') || 'http://localhost:3000';

const lines = [
  '# Généré par scripts/setup-neon-env.mjs — ne jamais commiter ce fichier.',
  `DATABASE_URL=${databaseUrl}`,
  `BETTER_AUTH_SECRET=${secret}`,
  `BETTER_AUTH_URL=${baseUrl}`,
];

fs.writeFileSync(envPath, `${lines.join('\n')}\n`, 'utf-8');
try {
  fs.chmodSync(envPath, 0o600);
} catch {
  /* Windows : ACL par défaut */
}

const host = new URL(databaseUrl).host;
const maskedHost = host.length > 18 ? `${host.slice(0, 6)}…${host.slice(-10)}` : '***';
console.log('.env écrit :');
console.log(`  DATABASE_URL        postgresql://…@${maskedHost}/… (non affiché)`);
console.log(`  BETTER_AUTH_SECRET  ${secret.length} caractères`);
console.log(`  BETTER_AUTH_URL     ${baseUrl}`);
