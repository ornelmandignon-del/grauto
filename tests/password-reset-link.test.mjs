import test from 'node:test';
import assert from 'node:assert/strict';
import {
  passwordResetRedirectUrl,
  getPasswordResetToken,
} from '../src/utils/passwordResetLink.ts';

const loc = (pathname = '/', search = '', hash = '') => ({ pathname, search, hash });

test('le lien de retour pointe vers /reset-password', () => {
  assert.equal(passwordResetRedirectUrl('https://grautomobile.fr'), 'https://grautomobile.fr/reset-password');
  assert.equal(passwordResetRedirectUrl('https://grautomobile.fr/'), 'https://grautomobile.fr/reset-password');
});

test('lecture du jeton depuis la requête', () => {
  assert.equal(getPasswordResetToken(loc('/reset-password', '?token=abc123')), 'abc123');
  assert.equal(getPasswordResetToken(loc('/', '?other=1')), null);
});

test('lecture du jeton dans le fragment, si le lien est réécrit', () => {
  assert.equal(getPasswordResetToken(loc('/', '', '#/reset-password?token=hash-token')), 'hash-token');
  assert.equal(getPasswordResetToken(loc('/', '', '#/reset-password/path-token')), 'path-token');
});
