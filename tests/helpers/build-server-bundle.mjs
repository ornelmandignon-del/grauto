/**
 * Compile server.ts en un seul fichier CJS pour les tests.
 *
 * Utilise l'API JavaScript d'esbuild : sur Linux, le binaire
 * node_modules/esbuild/bin/esbuild est un exécutable natif et non un script
 * Node, donc `node bin/esbuild` échoue. L'API fonctionne partout.
 */
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);

export function buildServerBundle(projectRoot, outfile) {
  const esbuild = require('esbuild');
  esbuild.buildSync({
    entryPoints: [path.join(projectRoot, 'server.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    packages: 'external',
    logLevel: 'warning',
    outfile: path.isAbsolute(outfile) ? outfile : path.join(projectRoot, outfile),
  });
}
