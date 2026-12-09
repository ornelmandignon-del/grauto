import test from 'node:test';
import assert from 'node:assert/strict';
import {
  renderPasswordResetEmail,
  renderVerifyEmail,
  mailConfigurationIssue,
  mailConfigured,
} from '../mailer.ts';

const url = 'https://grautomobile.fr/reset-password?token=abc123';

test('le gabarit de réinitialisation contient le lien et un texte brut', () => {
  const email = renderPasswordResetEmail({ name: 'Brice', url, expiresInMinutes: 60 });
  assert.match(email.subject, /GRAUTOMOBILE/);
  assert.match(email.html, /https:\/\/grautomobile\.fr\/reset-password\?token=abc123/);
  assert.match(email.html, /Brice/);
  assert.match(email.html, /60 minutes/);
  assert.match(email.text, /reset-password\?token=abc123/);
});

test("le gabarit de confirmation d'adresse contient le lien", () => {
  const email = renderVerifyEmail({ name: null, url, expiresInMinutes: 60 });
  assert.match(email.subject, /Confirmez votre adresse/);
  assert.match(email.html, /Confirmer mon adresse/);
  assert.match(email.text, /https:\/\/grautomobile\.fr\/reset-password\?token=abc123/);
});

test('le contenu saisi est échappé dans le HTML', () => {
  const email = renderPasswordResetEmail({ name: '<script>x</script>', url, expiresInMinutes: 60 });
  assert.ok(!email.html.includes('<script>x</script>'));
  assert.match(email.html, /&lt;script&gt;/);
});

test("l'absence de configuration est expliquée", () => {
  if (mailConfigured) {
    assert.equal(mailConfigurationIssue(), null);
  } else {
    assert.match(mailConfigurationIssue() ?? '', /RESEND_API_KEY|MAIL_FROM/);
  }
});
