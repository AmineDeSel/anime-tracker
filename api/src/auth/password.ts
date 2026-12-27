import { randomBytes } from "node:crypto";
import { Algorithm, hash, verify } from "@node-rs/argon2";

// ENF-06 : argon2id, avec les paramètres minimaux recommandés par l'OWASP
// (19 Mio de mémoire, 2 itérations, 1 fil). Le sel est aléatoire et inclus dans le haché.
const options = {
  algorithm: Algorithm.Argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

export function hashPassword(password: string): Promise<string> {
  return hash(password, options);
}

// Haché de référence pour les noms d'utilisateur inconnus : la connexion fait alors
// le même calcul que pour un compte existant, et le temps de réponse ne révèle pas
// si le nom existe (RG-03).
const dummyHash = hashPassword(randomBytes(16).toString("hex"));

export async function verifyPassword(passwordHash: string | null, password: string): Promise<boolean> {
  try {
    const ok = await verify(passwordHash ?? (await dummyHash), password);
    return passwordHash !== null && ok;
  } catch {
    return false;
  }
}
