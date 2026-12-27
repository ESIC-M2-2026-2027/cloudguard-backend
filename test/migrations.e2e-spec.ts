import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { DataSource, type MigrationInterface } from 'typeorm';
import { ENTITES, optionsConnexion } from './../src/database/connexion.js';

// Applique les migrations sur une base temporaire vide, supprimée à la fin.
describe('Migrations (e2e)', () => {
  const BASE = `e2e_migrations_${process.pid}`;
  const DOSSIER = join(import.meta.dirname, '../src/database/migrations');
  const options = optionsConnexion(new ConfigService());
  const admin = new DataSource(options);
  let db: DataSource;

  beforeAll(async () => {
    const modules = await Promise.all(
      readdirSync(DOSSIER).map(
        (fichier) =>
          import(join(DOSSIER, fichier)) as Promise<
            Record<string, new () => MigrationInterface>
          >,
      ),
    );
    await admin.initialize();
    await admin.query(`CREATE DATABASE ${BASE}`);
    db = new DataSource({
      ...options,
      database: BASE,
      entities: ENTITES,
      migrations: modules.flatMap((m) => Object.values(m)),
    });
    await db.initialize();
  });

  afterAll(async () => {
    if (db?.isInitialized) await db.destroy();
    await admin.query(`DROP DATABASE IF EXISTS ${BASE}`);
    await admin.destroy();
  });

  it('créent exactement le schéma des entités', async () => {
    await db.runMigrations();

    // Une différence ici = une entité modifiée sans migration : npm run migration:generate.
    const { upQueries } = await db.driver.createSchemaBuilder().log();
    expect(upQueries.map((q) => q.query)).toEqual([]);
  });

  it('ne se rejouent pas', async () => {
    expect(await db.runMigrations()).toEqual([]);
  });
});
