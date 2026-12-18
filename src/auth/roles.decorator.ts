import { SetMetadata } from '@nestjs/common';
import type { Role } from '../database/entities/utilisateur.entity.js';

export const ROLES_KEY = 'roles';

/**
 * Réserve une route à certains rôles (matrice des droits, TP2-01). Un utilisateur connecté
 * avec un autre rôle reçoit 403. Sans ce décorateur, la route est ouverte à tous les rôles.
 */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
