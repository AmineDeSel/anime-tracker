import { z } from "zod";

// RG-01 : 3 à 20 caractères, lettres (non accentuées), chiffres et tiret bas.
export const USERNAME_RULE =
  "Le nom d'utilisateur doit faire de 3 à 20 caractères : lettres, chiffres et tiret bas uniquement.";
// RG-02 : au moins 8 caractères, au moins une lettre et un chiffre.
export const PASSWORD_RULE =
  "Le mot de passe doit faire au moins 8 caractères et contenir au moins une lettre et un chiffre.";
// Borne haute technique, hors spec (voir docs/questions-dev.md, Q-03).
export const PASSWORD_MAX = 128;
export const PASSWORD_TOO_LONG = `Le mot de passe ne doit pas dépasser ${PASSWORD_MAX} caractères.`;

export const usernameSchema = z.string().regex(/^[A-Za-z0-9_]{3,20}$/, USERNAME_RULE);

export const passwordSchema = z
  .string()
  .min(8, PASSWORD_RULE)
  .max(PASSWORD_MAX, PASSWORD_TOO_LONG)
  .regex(/\p{L}/u, PASSWORD_RULE)
  .regex(/[0-9]/, PASSWORD_RULE);

export const registerSchema = z.object({
  username: z.string(USERNAME_RULE).pipe(usernameSchema),
  password: z.string(PASSWORD_RULE).pipe(passwordSchema),
});

// Pour la connexion, on ne vérifie que la présence des champs : les règles de format
// ne sont pas rappelées, pour ne rien révéler (RG-03).
export const loginSchema = z.object({
  username: z.string().min(1).max(256),
  password: z.string().min(1).max(256),
});

/** Le nom servant à l'unicité et à la connexion : insensible à la casse (Q-01). */
export function usernameKey(username: string): string {
  return username.toLowerCase();
}

/** Premier message d'erreur par champ, pour l'affichage sous chaque champ du formulaire. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    fields[key] ??= issue.message;
  }
  return fields;
}
