import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { SESSION_COOKIE } from './../src/auth/auth.constants.js';

// TP1-08 · Persistance : les données et la session survivent à un redémarrage complet de
// l'API (nouvelle instance, nouvelle connexion à la base). Rien n'est gardé en mémoire.
// Le redémarrage des conteneurs Docker est vérifié par scripts/recette-tp1-08.sh.
describe('Persistance après redémarrage de l’API (e2e)', () => {
  const email = 'e2e-persistance@cloudguard.test';
  const password = 'mot-de-passe-e2e';
  const service = 'Service e2e persistance';
  let app: INestApplication<App>;

  const demarrer = async (): Promise<INestApplication<App>> => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    const instance = module.createNestApplication<INestApplication<App>>();
    configureApp(instance);
    await instance.init();
    return instance;
  };

  const nettoyer = async (db: DataSource) => {
    await db.query(`DELETE FROM utilisateur WHERE email = $1`, [email]);
    await db.query(`DELETE FROM service WHERE nom = $1`, [service]);
  };

  const login = () =>
    request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password });

  afterAll(async () => {
    if (app) {
      await nettoyer(app.get(DataSource));
      await app.close();
    }
  });

  it('retrouve les données et la session après l’arrêt et le redémarrage de l’API', async () => {
    // 1re instance : on écrit des données et on se connecte.
    app = await demarrer();
    const db = app.get(DataSource);
    await nettoyer(db);
    await db.query(
      `INSERT INTO utilisateur (nom, prenom, email, role, mot_de_passe)
       VALUES ('E2E', 'Persistance', $1, 'SUPERVISOR', $2)`,
      [email, await bcrypt.hash(password, 4)],
    );
    await db.query(`INSERT INTO service (nom) VALUES ($1)`, [service]);

    const res = await login().expect(200);
    const cookie = (res.get('Set-Cookie') ?? [])
      .find((c) => c.startsWith(`${SESSION_COOKIE}=`))
      ?.split(';')[0];
    expect(cookie).toBeDefined();

    // Arrêt complet : serveur HTTP et connexions à la base fermés.
    await app.close();
    expect(db.isInitialized).toBe(false);

    // 2e instance : tout doit être relu depuis PostgreSQL.
    app = await demarrer();
    const db2 = app.get(DataSource);
    expect(db2).not.toBe(db);

    const [compte] = await db2.query(
      `SELECT role FROM utilisateur WHERE email = $1`,
      [email],
    );
    expect(compte).toEqual({ role: 'SUPERVISOR' });
    const services = await db2.query(`SELECT 1 FROM service WHERE nom = $1`, [
      service,
    ]);
    expect(services).toHaveLength(1);

    // La session d'avant le redémarrage reste valide (jeton signé, pas de session en mémoire).
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', cookie!)
      .expect(200)
      .expect((r) =>
        expect(r.body).toMatchObject({ email, role: 'SUPERVISOR' }),
      );

    // Et on peut toujours se connecter.
    await login().expect(200);
  });
});
