import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

function removePreloadPlugin() {
  return {
    name: 'remove-unwanted-preload',
    transformIndexHtml(html) {
      // Retire les précharge de chunks non critiques pour la première page.
      return html.replace(
        /<link rel="modulepreload" crossorigin href="\/assets\/charts-[^>]+>\s*<link rel="modulepreload" crossorigin href="\/assets\/pdf-[^>]+>\s*/,
        ''
      );
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), removePreloadPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          // Les chunks nommés ne contiennent que leurs modules explicites :
          // les dépendances partagées (React, aide Vite) restent dans l'entrée.
          onlyExplicitManualChunks: true,
          manualChunks(id) {
            // Dépendances utilitaires lourdes : chunk dédié.
            if (id.includes('node_modules')) {
              if (id.includes('better-auth')) return 'auth';
              if (id.includes('recharts')) return 'charts';
              if (id.includes('recharts') === false && id.includes('lucide')) return 'icons';
              if (id.includes('@google/genai')) return 'genai';
              if (id.includes('@neondatabase/serverless')) return 'neon';
              if (id.includes('jspdf')) return 'pdf';
            }
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
