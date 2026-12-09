import test from 'node:test';
import assert from 'node:assert/strict';
import { describeFavoriteSyncFailure } from '../src/services/accountFavorites.ts';

test("une synchronisation réussie n'affiche rien", () => {
  assert.equal(describeFavoriteSyncFailure({ status: 'ok', data: null }), null);
});

test('une session expirée (401) invite à se reconnecter', () => {
  const notice = describeFavoriteSyncFailure({ status: 'unauthenticated' });
  assert.ok(notice);
  assert.equal(notice.actionLabel, 'Se reconnecter');
  assert.match(notice.message, /session a expiré/i);
});

test('les autres échecs sont signalés et réessayables', () => {
  const notice = describeFavoriteSyncFailure({
    status: 'unavailable',
    message: 'Service de synchronisation indisponible.',
  });
  assert.ok(notice);
  assert.equal(notice.actionLabel, 'Réessayer');
  assert.match(notice.message, /Service de synchronisation indisponible/);
  assert.match(notice.message, /restent enregistrés sur cet appareil/i);
  assert.notEqual(notice.title, '');
});
