/**
 * Verrou de migration : Firebase / Firestore ne doit pas revenir.
 *
 * Vérifie l'absence des fichiers, des dépendances et des imports supprimés lors
 * du passage à Better Auth + Neon. Volontairement statique : aucun réseau.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function read(relativePath) {
  return fs.readFileSync(path.join(projectRoot, relativePath), 'utf-8');
}

function walk(directory, files = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath, files);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

describe('Firebase supprimé du projet', () => {
  test('aucun fichier Firebase/Firestore ne subsiste', () => {
    const removed = [
      'firestore.rules',
      'firebase-applet-config.json',
      'firebase-blueprint.json',
      'src/lib/firebase.ts',
      'src/services/firebaseFavorites.ts',
      'src/components/FirebaseSyncModal.tsx',
    ];

    for (const relativePath of removed) {
      assert.equal(
        fs.existsSync(path.join(projectRoot, relativePath)),
        false,
        `${relativePath} aurait dû être supprimé`
      );
    }
  });

  test('la dépendance firebase est absente de package.json', () => {
    const pkg = JSON.parse(read('package.json'));
    assert.equal(pkg.dependencies?.firebase, undefined);
    assert.equal(pkg.devDependencies?.firebase, undefined);
    assert.ok(pkg.dependencies['better-auth'], 'better-auth doit être une dépendance');
    assert.ok(
      pkg.dependencies['@neondatabase/serverless'],
      '@neondatabase/serverless doit être une dépendance'
    );
  });

  test('aucun import firebase/firestore dans le code source', () => {
    const offenders = [];

    for (const file of walk(path.join(projectRoot, 'src')).concat([
      path.join(projectRoot, 'server.ts'),
      path.join(projectRoot, 'auth.ts'),
    ])) {
      const content = fs.readFileSync(file, 'utf-8');
      if (/from\s+['"]firebase|from\s+['"]@firebase|require\(['"]firebase/.test(content)) {
        offenders.push(path.relative(projectRoot, file));
      }
    }

    assert.deepEqual(offenders, [], `imports Firebase résiduels : ${offenders.join(', ')}`);
  });

  test('les comptes passent par Better Auth côté serveur', () => {
    const authSource = read('auth.ts');
    assert.match(authSource, /betterAuth\(/);
    assert.match(authSource, /@neondatabase\/serverless/);

    const serverSource = read('server.ts');
    assert.match(serverSource, /toNodeHandler\(auth\)/);
    assert.match(serverSource, /\/api\/account\/favorites/);
  });
});
