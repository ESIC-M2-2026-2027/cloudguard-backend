import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { ENTITES, optionsConnexion } from './connexion.js';

// Utilisé uniquement par la CLI de TypeORM (scripts npm migration:*), hors de NestJS.
// Sans Docker, les variables viennent de .env ; celles déjà définies restent prioritaires.
if (existsSync('.env')) process.loadEnvFile();

export default new DataSource({
  ...optionsConnexion(new ConfigService()),
  entities: ENTITES,
  migrations: [join(import.meta.dirname, 'migrations', '*.js')],
  synchronize: false,
});
