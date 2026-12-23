/**
 * Routes Worker : IA (repli sans clé Gemini), estimateur de prix et sitemap.
 *
 * Le Worker est compilé avec esbuild et importé directement dans Node, avec une
 * base en mémoire : aucun accès réseau ni donnée du projet n'est utilisé.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const buildDir = path.join(projectRoot, '.test-build-worker-ai');
const outfile = path.join(buildDir, 'worker.mjs');

const ADMIN_TOKEN = `worker-ai-token-${Math.random().toString(36).slice(2)}`;

const VEHICLES = [
  {
    id: 'veh-test-1',
    slug: 'peugeot-208-gt',
    title: 'Peugeot 208 GT',
    description: 'Citadine de test',
    category: 'Citadine',
    condition: 'Occasion',
    price: 20000,
    isPremium: false,
    isVerified: true,
    viewsCount: 10,
    createdAt: '2026-01-10T10:00:00.000Z',
    specs: {
      brand: 'Peugeot',
      model: '208',
      year: 2021,
      mileage: 30000,
      fuel: 'Essence',
      transmission: 'Manuelle',
      powerHP: 100,
    },
    seller: { type: 'professional' },
    location: { city: 'Lyon' },
  },
  {
    id: 'veh-test-2',
    slug: 'peugeot-208-allure',
    title: 'Peugeot 208 Allure',
    description: 'Citadine de test 2',
    category: 'Citadine',
    condition: 'Occasion',
    price: 18500,
    isPremium: false,
    isVerified: true,
    viewsCount: 5,
    createdAt: '2026-01-05T10:00:00.000Z',
    specs: {
      brand: 'Peugeot',
      model: '208',
      year: 2020,
      mileage: 45000,
      fuel: 'Essence',
      transmission: 'Manuelle',
      powerHP: 100,
    },
    seller: { type: 'professional' },
    location: { city: 'Lyon' },
  },
];

function fakeDb(vehicles) {
  return {
    prepare(sql) {
      const statement = {
        bind() {
          return statement;
        },
        async all() {
          if (/FROM\s+app_vehicles/i.test(sql)) {
            return { results: vehicles.map((v) => ({ data: JSON.stringify(v) })) };
          }
          return { results: [] };
        },
        async first() {
          return null;
        },
        async run() {
          return { success: true };
        },
      };
      return statement;
    },
  };
}

let handleApi;

before(async () => {
  fs.rmSync(buildDir, { recursive: true, force: true });
  const esbuild = require('esbuild');
  esbuild.buildSync({
    entryPoints: [path.join(projectRoot, 'worker/index.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    packages: 'external',
    logLevel: 'warning',
    outfile,
  });
  ({ handleApi } = await import(pathToFileURL(outfile).href));
});

after(() => {
  fs.rmSync(buildDir, { recursive: true, force: true });
});

function call(env, method, routePath, { token, body, rawBody } = {}) {
  const headers = {};
  if (token !== undefined) headers['x-admin-token'] = token;
  if (body !== undefined || rawBody !== undefined) headers['content-type'] = 'application/json';
  const url = new URL(`https://grautoo.test${routePath}`);
  const request = new Request(url, {
    method,
    headers,
    body: rawBody !== undefined ? rawBody : body === undefined ? undefined : JSON.stringify(body),
  });
  return handleApi(request, env, url);
}

function makeEnv() {
  return {
    DB: fakeDb(VEHICLES),
    ASSETS: { fetch: async () => new Response('not found', { status: 404 }) },
    ADMIN_TOKEN,
    // Pas de clé Gemini : les routes IA doivent utiliser leur repli.
    GEMINI_API_KEY: '',
  };
}

describe('GET /api/sitemap', () => {
  test('renvoie les URL statiques et chaque véhicule', async () => {
    const res = await call(makeEnv(), 'GET', '/api/sitemap');
    assert.equal(res.status, 200);
    const payload = await res.json();
    assert.equal(payload.activeVehiclesCount, 2);
    assert.equal(payload.totalUrls, 5);
    assert.equal(payload.urls.some((u) => u.url === 'https://grautoo.test/'), true);
    assert.equal(payload.urls.some((u) => u.url === 'https://grautoo.test/vehicle/veh-test-1'), true);
    assert.equal(payload.urls.some((u) => u.title === 'Peugeot 208 GT'), true);
  });
});

describe('estimateur de prix', () => {
  test('POST /api/vehicles/estimate-price calcule une estimation', async () => {
    const res = await call(makeEnv(), 'POST', '/api/vehicles/estimate-price', {
      body: { make: 'Peugeot', model: '208', year: 2021, mileage: 32000, fuel: 'Essence' },
    });
    assert.equal(res.status, 200);
    const estimate = await res.json();
    assert.ok(estimate.recommendedPrice > 0);
    assert.equal(estimate.matchBasis, 'exact_model');
    assert.ok(Array.isArray(estimate.comparables));
    assert.ok(estimate.comparables.length > 0);
    assert.equal(typeof estimate.summaryText, 'string');
  });

  test('POST /api/vehicles/estimate-price refuse les entrées invalides', async () => {
    const env = makeEnv();
    let res = await call(env, 'POST', '/api/vehicles/estimate-price', { body: { make: 'P', year: 2020, mileage: 1000 } });
    assert.equal(res.status, 400);

    res = await call(env, 'POST', '/api/vehicles/estimate-price', { body: { make: 'Peugeot', year: 1800, mileage: 1000 } });
    assert.equal(res.status, 400);

    res = await call(env, 'POST', '/api/vehicles/estimate-price', { body: { make: 'Peugeot', year: 2020, mileage: -5 } });
    assert.equal(res.status, 400);

    res = await call(env, 'POST', '/api/vehicles/estimate-price', { rawBody: '{invalide' });
    assert.equal(res.status, 400);
  });

  test('GET /api/vehicles/:id/price-estimate répond pour un véhicule et 404 sinon', async () => {
    const env = makeEnv();
    let res = await call(env, 'GET', '/api/vehicles/veh-test-1/price-estimate');
    assert.equal(res.status, 200);
    const estimate = await res.json();
    assert.equal(estimate.matchBasis, 'exact_model');
    assert.equal(estimate.marketPosition, 'fair_price');

    res = await call(env, 'GET', '/api/vehicles/veh-inconnu/price-estimate');
    assert.equal(res.status, 404);
  });
});

describe('routes IA sans GEMINI_API_KEY', () => {
  test('POST /api/ai/pitch reste protégé par le jeton admin', async () => {
    const res = await call(makeEnv(), 'POST', '/api/ai/pitch', {
      body: { brand: 'Peugeot', model: '208', year: 2021, mileage: 30000 },
    });
    assert.equal(res.status, 401);
  });

  test('POST /api/ai/pitch renvoie le texte de repli pour un admin', async () => {
    const res = await call(makeEnv(), 'POST', '/api/ai/pitch', {
      token: ADMIN_TOKEN,
      body: {
        brand: 'Peugeot',
        model: '208',
        year: 2021,
        mileage: 30000,
        fuel: 'Essence',
        transmission: 'Manuelle',
        powerHP: 100,
        color: 'Rouge',
        features: ['GPS', 'Caméra'],
      },
    });
    assert.equal(res.status, 200);
    const payload = await res.json();
    assert.match(payload.pitch, /Exceptionnelle Peugeot 208/);
    assert.match(payload.pitch, /GPS, Caméra/);
  });

  test('POST /api/ai/recommendations renvoie des recommandations de repli', async () => {
    const res = await call(makeEnv(), 'POST', '/api/ai/recommendations', {
      body: { limit: 2, userBehavior: { viewedVehicles: ['veh-test-1'] } },
    });
    assert.equal(res.status, 200);
    const payload = await res.json();
    assert.equal(payload.recommendations.length, 2);
    assert.equal(payload.recommendations[0].vehicle.id, 'veh-test-1');
    assert.equal(payload.recommendations[0].matchScore, 98);
    assert.equal(typeof payload.aiPersonaSummary, 'string');
  });

  test('POST /api/ai/chatbot renvoie la réponse de repli sans vente', async () => {
    const res = await call(makeEnv(), 'POST', '/api/ai/chatbot', {
      body: { message: 'Parlez-moi de la Peugeot 208', selectedVehicleId: 'veh-test-2' },
    });
    assert.equal(res.status, 200);
    const payload = await res.json();
    assert.equal(typeof payload.reply, 'string');
    assert.equal(payload.answer, payload.reply);
    assert.equal(payload.invoiceReady, false);
    assert.equal(payload.nextStep, 'assistance');
    assert.equal(payload.targetVehicle.id, 'veh-test-2');
    assert.equal(payload.suggestedVehicles.length, 2);
  });

  test('la clé Gemini d’exemple MY_GEMINI_API_KEY garde le repli sur les trois routes IA', async () => {
    const env = { ...makeEnv(), GEMINI_API_KEY: 'MY_GEMINI_API_KEY' };

    let res = await call(env, 'POST', '/api/ai/pitch', {
      token: ADMIN_TOKEN,
      body: {
        brand: 'Peugeot',
        model: '208',
        year: 2021,
        mileage: 30000,
        fuel: 'Essence',
        transmission: 'Manuelle',
        powerHP: 100,
        color: 'Rouge',
        features: ['GPS'],
      },
    });
    assert.equal(res.status, 200);
    let payload = await res.json();
    assert.match(payload.pitch, /Exceptionnelle Peugeot 208/);

    res = await call(env, 'POST', '/api/ai/recommendations', { body: { limit: 2 } });
    assert.equal(res.status, 200);
    payload = await res.json();
    assert.equal(payload.recommendations.length, 2);
    assert.equal(payload.recommendations[0].matchScore, 98);
    assert.equal(typeof payload.aiPersonaSummary, 'string');

    res = await call(env, 'POST', '/api/ai/chatbot', { body: { message: 'Bonjour', selectedVehicleId: 'veh-test-1' } });
    assert.equal(res.status, 200);
    payload = await res.json();
    assert.match(payload.reply, /assistant d'information GRAUTOMOBILE/);
    assert.equal(payload.answer, payload.reply);
    assert.equal(payload.invoiceReady, false);
    assert.equal(payload.targetVehicle.id, 'veh-test-1');
  });
});
