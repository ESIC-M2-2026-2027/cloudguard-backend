// Génère la migration qui amène le schéma des migrations existantes à celui des entités.
// Usage : npm run migration:generate -- NomDeLaMigration
//
// La comparaison se fait sur une base temporaire, vide puis migrée : la base de développement
// ne convient pas, DB_SYNCHRONIZE=true l'a déjà mise à jour (aucune différence à trouver).
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import pg from 'pg';

const nom = process.argv[2];
if (!/^[A-Z][A-Za-z0-9]*$/.test(nom ?? '')) {
  console.error('Usage : npm run migration:generate -- NomDeLaMigration');
  process.exit(1);
}
if (existsSync('.env')) process.loadEnvFile();

const DOSSIER = 'src/database/migrations';
const BASE_TEMPORAIRE = `migration_tmp_${process.pid}`;
const typeorm = (...args) =>
  execFileSync(
    'npx',
    ['typeorm', ...args, '-d', 'dist/database/data-source.js'],
    { stdio: 'inherit', env: { ...process.env, DB_NAME: BASE_TEMPORAIRE } },
  );

const client = new pg.Client({
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  user: process.env.DB_USER ?? 'cloudguard',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME ?? 'cloudguard',
});
await client.connect();
await client.query(`CREATE DATABASE ${BASE_TEMPORAIRE}`);
try {
  if (readdirSync(DOSSIER).some((f) => f.endsWith('.ts'))) {
    typeorm('migration:run');
  }
  typeorm('migration:generate', `${DOSSIER}/${nom}`, '--pretty');
  execFileSync('npx', ['prettier', '--write', DOSSIER], { stdio: 'inherit' });
} catch {
  process.exitCode = 1; // le détail est déjà affiché par la commande en échec
} finally {
  await client.query(`DROP DATABASE ${BASE_TEMPORAIRE}`);
  await client.end();
}
