import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { SESSION_COOKIE } from './../src/auth/auth.constants.js';

// Parcours complet login → /me → logout contre la vraie base. Le compte de test est créé
// au début et supprimé à la fin.
describe('Authentification (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  const email = 'e2e-auth@cloudguard.test';
  const password = 'mot-de-passe-e2e';

  const login = (body: object) =>
    request(app.getHttpServer()).post('/api/auth/login').send(body);

  const cookieDe = (res: request.Response): string => {
    const cookies = res.get('Set-Cookie') ?? [];
    const cookie = cookies.find((c) => c.startsWith(`${SESSION_COOKIE}=`));
    if (!cookie) throw new Error('cookie de session absent');
    return cookie;
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();

    db = app.get(DataSource);
    await db.query(`DELETE FROM utilisateur WHERE email = $1`, [email]);
    await db.query(
      `INSERT INTO utilisateur (nom, prenom, email, role, mot_de_passe)
       VALUES ('E2E', 'Auth', $1, 'TECHNICIAN', $2)`,
      [email, await bcrypt.hash(password, 4)],
    );
  });

  afterAll(async () => {
    await db.query(`DELETE FROM utilisateur WHERE email = $1`, [email]);
    await app.close();
  });

  it('stocke le mot de passe haché, jamais en clair', async () => {
    const [ligne] = await db.query(
      `SELECT mot_de_passe FROM utilisateur WHERE email = $1`,
      [email],
    );
    expect(ligne.mot_de_passe).not.toBe(password);
    expect(ligne.mot_de_passe).toMatch(/^\$2[aby]\$/);
  });

  it('login : pose un cookie httpOnly SameSite=Lax et renvoie le profil sans hash', async () => {
    const res = await login({ email, password }).expect(200);

    const cookie = cookieDe(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(res.body).toMatchObject({ email, role: 'TECHNICIAN' });
    expect(res.body).not.toHaveProperty('motDePasse');
    expect(JSON.stringify(res.body)).not.toContain('$2');
  });

  it.each([
    ['mauvais mot de passe', { email, password: 'faux' }],
    ['email inconnu', { email: 'personne@cloudguard.test', password }],
  ])('login : 401 avec un message générique (%s)', async (_, body) => {
    const res = await login(body).expect(401);
    expect(res.body.message).toBe('Email ou mot de passe incorrect');
    expect(res.get('Set-Cookie')).toBeUndefined();
  });

  it('login : 400 si un champ manque', () =>
    login({ email }).expect(400));

  it('/me : 401 sans cookie', () =>
    request(app.getHttpServer()).get('/api/auth/me').expect(401));

  it('/me : 401 avec un jeton falsifié', () =>
    request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', `${SESSION_COOKIE}=faux.jeton.signe`)
      .expect(401));

  it('/me : renvoie le profil et le rôle avec le cookie', async () => {
    const cookie = cookieDe(await login({ email, password }));

    const res = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', cookie.split(';')[0])
      .expect(200);

    expect(res.body).toEqual({
      id: expect.any(Number),
      nom: 'E2E',
      prenom: 'Auth',
      email,
      role: 'TECHNICIAN',
    });
  });

  it('logout : efface le cookie de session', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/logout')
      .expect(204);
    expect(cookieDe(res)).toMatch(/Expires=Thu, 01 Jan 1970/);
  });

  it('/health reste public', () =>
    request(app.getHttpServer()).get('/api/health').expect(200));
});
