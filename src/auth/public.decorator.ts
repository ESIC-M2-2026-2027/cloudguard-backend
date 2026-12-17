import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Rend une route accessible sans être connecté. Toutes les autres routes de l'API
 * exigent une session valide (AuthGuard global) et répondent 401 sinon.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
