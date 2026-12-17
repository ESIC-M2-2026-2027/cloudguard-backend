import type { Role } from '../database/entities/utilisateur.entity.js';

/** Nom du cookie httpOnly qui porte le jeton de session. */
export const SESSION_COOKIE = 'cloudguard_session';

/** Durée de session par défaut (secondes) si JWT_EXPIRES_IN n'est pas défini. */
export const DEFAULT_EXPIRES_IN = 3600;

/** Longueur minimale du secret de signature (32 caractères = 256 bits en ASCII). */
export const MIN_SECRET_LENGTH = 32;

/** Contenu signé dans le jeton : uniquement l'identifiant et le rôle. */
export type JwtPayload = { sub: number; role: Role };

/** Utilisateur connecté, placé sur la requête par l'AuthGuard. */
export type SessionUser = { id: number; role: Role };
