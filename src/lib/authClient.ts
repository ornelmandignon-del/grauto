import { createAuthClient } from 'better-auth/react';

/**
 * Client Better Auth (remplace la session anonyme gérée auparavant par Firebase).
 * Les appels passent par les cookies de session HttpOnly posés par le serveur.
 */
export const authClient = createAuthClient({
  baseURL: typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000',
});

export const { signIn, signUp, signOut } = authClient;

/** Demande l'envoi d'un e-mail de réinitialisation de mot de passe. */
export async function requestPasswordResetEmail(email: string, redirectTo: string) {
  return authClient.requestPasswordReset({ email, redirectTo });
}

/** Renvoie l'e-mail de confirmation d'adresse. */
export async function resendVerificationEmail(email: string, callbackURL: string) {
  return authClient.sendVerificationEmail({ email, callbackURL });
}

/** Applique un nouveau mot de passe avec le jeton reçu par e-mail. */
export async function resetPasswordWithToken(token: string, newPassword: string) {
  return authClient.resetPassword({ token, newPassword });
}

/** Contrat de session réellement renvoyé par Better Auth. */
export interface AccountUser {
  id: string;
  email: string;
  name?: string | null;
  emailVerified?: boolean;
}

export interface AccountSession {
  user: AccountUser;
  session: {
    id: string;
    expiresAt: Date | string;
  };
}

/**
 * Sans plugin déclaré, Better Auth 1.7 infère `never` pour la session côté
 * client. On rétablit ici le contrat documenté, en un seul endroit.
 */
export function useAccountSession() {
  const state = authClient.useSession();
  return {
    isPending: Boolean(state.isPending),
    data: (state.data as AccountSession | null | undefined) ?? null,
  };
}
