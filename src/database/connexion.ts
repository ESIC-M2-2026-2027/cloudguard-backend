import type { ConfigService } from '@nestjs/config';
import { Historique } from './entities/historique.entity.js';
import { Incident } from './entities/incident.entity.js';
import { Service } from './entities/service.entity.js';
import { Utilisateur } from './entities/utilisateur.entity.js';

/** Les 4 tables du MLD (docs/database/mcd-mld.md). */
export const ENTITES = [Utilisateur, Service, Incident, Historique];

/** Connexion à PostgreSQL, commune à l'API (app.module.ts) et aux migrations (data-source.ts). */
export const optionsConnexion = (config: ConfigService) => ({
  type: 'postgres' as const,
  host: config.get<string>('DB_HOST', 'localhost'),
  port: Number(config.get<string>('DB_PORT', '5432')),
  username: config.get<string>('DB_USER', 'cloudguard'),
  // Pas de mot de passe par défaut dans le code : il doit venir de l'environnement.
  password: config.getOrThrow<string>('DB_PASSWORD'),
  database: config.get<string>('DB_NAME', 'cloudguard'),
});
