/**
 * Envoi d'e-mails transactionnels (réinitialisation de mot de passe).
 *
 * Passerelle HTTP Resend : aucune dépendance npm supplémentaire.
 * Variables attendues dans `.env` :
 *   RESEND_API_KEY  clé API du fournisseur d'envoi
 *   MAIL_FROM       expéditeur, par exemple "GRAUTOMOBILE <no-reply@grautomobile.fr>"
 *
 * Sans ces deux variables, `mailConfigured` vaut false : aucune tentative
 * d'envoi, et l'application explique la configuration manquante au lieu
 * d'ignorer la demande.
 */
import 'dotenv/config';

const apiKey = (process.env.RESEND_API_KEY || '').trim();
const mailFrom = (process.env.MAIL_FROM || '').trim();

const APP_NAME = 'GRAUTOMOBILE';
const MAIL_ENDPOINT = 'https://api.resend.com/emails';
const EMAIL_PATTERN = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

export const mailConfigured = apiKey.length > 0 && mailFrom.length > 0;

/** Décrit ce qui manque pour pouvoir envoyer un e-mail. null si tout est prêt. */
export function mailConfigurationIssue(): string | null {
  if (!apiKey) return "RESEND_API_KEY n'est pas configuré : aucun e-mail ne peut partir.";
  if (!mailFrom) return "MAIL_FROM n'est pas configuré : l'adresse d'expédition est inconnue.";
  return null;
}

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** Envoie un e-mail. Lève une erreur explicite si l'envoi échoue. */
export async function sendMail(message: MailMessage): Promise<void> {
  if (!mailConfigured) {
    throw new Error(mailConfigurationIssue() || "Envoi d'e-mails non configuré.");
  }
  if (!EMAIL_PATTERN.test(message.to)) {
    throw new Error('Adresse e-mail du destinataire invalide.');
  }

  const response = await fetch(MAIL_ENDPOINT, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from: mailFrom,
      to: [message.to],
      subject: message.subject,
      html: message.html,
      text: message.text,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(
      `Envoi refusé par le fournisseur (HTTP ${response.status}). ${detail.slice(0, 300)}`.trim()
    );
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface EmailLayoutParams {
  title: string;
  greeting: string;
  intro: string;
  buttonLabel: string;
  buttonUrl: string;
  note: string;
}

/**
 * Gabarit commun à tous les e-mails de l'application : en-tête sombre,
 * bouton ambre, pied de page sobre. Un seul endroit à modifier.
 */
export function renderEmailLayout({
  title,
  greeting,
  intro,
  buttonLabel,
  buttonUrl,
  note,
}: EmailLayoutParams): string {
  const safeUrl = escapeHtml(buttonUrl);
  return `<!DOCTYPE html>
<html lang="fr">
  <body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="background:#0f172a;padding:20px 24px;">
                <span style="color:#fbbf24;font-size:13px;font-weight:bold;letter-spacing:1px;">${APP_NAME}</span>
                <div style="color:#ffffff;font-size:18px;font-weight:bold;margin-top:6px;">${escapeHtml(title)}</div>
              </td>
            </tr>
            <tr>
              <td style="padding:24px;">
                <p style="margin:0 0 12px;font-size:14px;line-height:21px;">${escapeHtml(greeting)}</p>
                <p style="margin:0 0 20px;font-size:14px;line-height:21px;color:#334155;">${escapeHtml(intro)}</p>
                <p style="margin:0 0 20px;">
                  <a href="${safeUrl}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;font-size:14px;font-weight:bold;padding:12px 20px;border-radius:10px;">${escapeHtml(buttonLabel)}</a>
                </p>
                <p style="margin:0 0 8px;font-size:12px;line-height:18px;color:#64748b;">Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :</p>
                <p style="margin:0 0 20px;font-size:12px;line-height:18px;word-break:break-all;">
                  <a href="${safeUrl}" style="color:#0f172a;">${safeUrl}</a>
                </p>
                <p style="margin:0;font-size:12px;line-height:18px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:16px;">${escapeHtml(note)}</p>
              </td>
            </tr>
            <tr>
              <td style="background:#f8fafc;padding:14px 24px;font-size:11px;color:#94a3b8;">
                ${APP_NAME} — Marketplace automobile certifiée. Cet e-mail a été envoyé automatiquement.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

/** E-mail de confirmation d'adresse. */
export function renderVerifyEmail(params: {
  name?: string | null;
  url: string;
  expiresInMinutes: number;
}): RenderedEmail {
  const firstName = (params.name || '').trim();
  const greeting = firstName ? `Bonjour ${firstName},` : 'Bonjour,';
  const intro = `Confirmez votre adresse e-mail pour activer votre compte ${APP_NAME}. Sans cette confirmation, la connexion reste bloquée.`;
  const note = `Ce lien expire dans ${params.expiresInMinutes} minutes. Si vous n'avez pas créé de compte, ignorez cet e-mail.`;

  return {
    subject: `${APP_NAME} — Confirmez votre adresse e-mail`,
    html: renderEmailLayout({
      title: "Confirmer votre adresse e-mail",
      greeting,
      intro,
      buttonLabel: 'Confirmer mon adresse',
      buttonUrl: params.url,
      note,
    }),
    text: [
      greeting,
      '',
      intro,
      '',
      `Confirmer mon adresse : ${params.url}`,
      '',
      note,
      '',
      `${APP_NAME} — Marketplace automobile certifiée.`,
    ].join('\n'),
  };
}

/** E-mail de réinitialisation de mot de passe. */
export function renderPasswordResetEmail(params: {
  name?: string | null;
  url: string;
  expiresInMinutes: number;
}): RenderedEmail {
  const firstName = (params.name || '').trim();
  const greeting = firstName ? `Bonjour ${firstName},` : 'Bonjour,';
  const intro = `Une demande de réinitialisation de votre mot de passe ${APP_NAME} vient d'être reçue. Choisissez un nouveau mot de passe en cliquant sur le bouton ci-dessous.`;
  const note = `Ce lien expire dans ${params.expiresInMinutes} minutes et ne peut servir qu'une seule fois. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : votre mot de passe reste inchangé.`;

  return {
    subject: `${APP_NAME} — Réinitialisation de votre mot de passe`,
    html: renderEmailLayout({
      title: 'Réinitialiser votre mot de passe',
      greeting,
      intro,
      buttonLabel: 'Choisir un nouveau mot de passe',
      buttonUrl: params.url,
      note,
    }),
    text: [
      `${greeting}`,
      '',
      intro,
      '',
      `Choisir un nouveau mot de passe : ${params.url}`,
      '',
      note,
      '',
      `${APP_NAME} — Marketplace automobile certifiée.`,
    ].join('\n'),
  };
}
