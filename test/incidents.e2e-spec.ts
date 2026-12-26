import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { SESSION_COOKIE } from './../src/auth/auth.constants.js';

// TP1-09 · GET /api/services, GET et POST /api/incidents contre la vraie base.
// Un compte et un service de test sont créés au début ; tout est supprimé à la fin.
describe('Services et incidents (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let cookie: string;
  let utilisateurId: number;
  let serviceId: number;
  const email = 'e2e-incidents@cloudguard.test';
  const password = 'mot-de-passe-e2e';
  const nomService = 'Service e2e incidents';

  const http = () => request(app.getHttpServer());
  const creer = (body: object) =>
    http().post('/api/incidents').set('Cookie', cookie).send(body);
  const valide = () => ({
    titre: 'Panne e2e',
    description: 'Description e2e',
    priorite: 'HIGH',
    serviceId,
  });

  const nettoyer = async () => {
    await db.query(
      `DELETE FROM historique WHERE id_incident IN
         (SELECT id_incident FROM incident WHERE id_service IN
           (SELECT id_service FROM service WHERE nom = $1))`,
      [nomService],
    );
    await db.query(
      `DELETE FROM incident WHERE id_service IN
         (SELECT id_service FROM service WHERE nom = $1)`,
      [nomService],
    );
    await db.query(`DELETE FROM service WHERE nom = $1`, [nomService]);
    await db.query(`DELETE FROM utilisateur WHERE email = $1`, [email]);
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    db = app.get(DataSource);
    await nettoyer();

    [{ id_utilisateur: utilisateurId }] = await db.query(
      `INSERT INTO utilisateur (nom, prenom, email, role, mot_de_passe)
       VALUES ('E2E', 'Incidents', $1, 'TECHNICIAN', $2) RETURNING id_utilisateur`,
      [email, await bcrypt.hash(password, 4)],
    );
    [{ id_service: serviceId }] = await db.query(
      `INSERT INTO service (nom, description) VALUES ($1, 'Service de test')
       RETURNING id_service`,
      [nomService],
    );

    const res = await http()
      .post('/api/auth/login')
      .send({ email, password })
      .expect(200);
    cookie = (res.get('Set-Cookie') ?? [])
      .find((c) => c.startsWith(`${SESSION_COOKIE}=`))!
      .split(';')[0];
  });

  afterAll(async () => {
    await nettoyer();
    await app.close();
  });

  describe('sans session', () => {
    it.each([
      ['GET', '/api/services'],
      ['GET', '/api/incidents'],
      ['POST', '/api/incidents'],
    ])('%s %s → 401', async (methode, url) => {
      const req =
        methode === 'GET' ? http().get(url) : http().post(url).send(valide());
      await req.expect(401);
    });
  });

  it('GET /api/services : liste triée par nom', async () => {
    const res = await http()
      .get('/api/services')
      .set('Cookie', cookie)
      .expect(200);

    expect(res.body).toContainEqual({
      id: serviceId,
      nom: nomService,
      description: 'Service de test',
    });
    const noms = res.body.map((s: { nom: string }) => s.nom);
    expect(noms).toEqual([...noms].sort((a, b) => a.localeCompare(b)));
  });

  describe('POST /api/incidents', () => {
    it('crée un incident OPEN, déclaré par l’utilisateur connecté, sans affectation', async () => {
      const res = await creer(valide()).expect(201);

      expect(res.body).toMatchObject({
        id: expect.any(Number),
        titre: 'Panne e2e',
        description: 'Description e2e',
        priorite: 'HIGH',
        statut: 'OPEN',
        dateResolution: null,
        service: { id: serviceId, nom: nomService },
        creePar: { id: utilisateurId, nom: 'E2E', prenom: 'Incidents' },
        affecteA: null,
      });
      expect(Number.isNaN(Date.parse(res.body.dateCreation))).toBe(false);
      expect(JSON.stringify(res.body)).not.toContain('@'); // pas d'email exposé
    });

    it('enregistre une ligne d’historique CREATION', async () => {
      const { body } = await creer(valide()).expect(201);
      const lignes = await db.query(
        `SELECT action, ancienne_valeur, nouvelle_valeur, change_par_id
         FROM historique WHERE id_incident = $1`,
        [body.id],
      );
      expect(lignes).toEqual([
        {
          action: 'CREATION',
          ancienne_valeur: null,
          nouvelle_valeur: 'OPEN',
          change_par_id: utilisateurId,
        },
      ]);
    });

    it('force le statut OPEN et ignore déclarant / affectation envoyés', async () => {
      const { body } = await creer({
        ...valide(),
        statut: 'RESOLVED',
        creePar: 1,
        affecteA: 1,
        dateResolution: '2026-01-01',
      }).expect(201);

      expect(body).toMatchObject({
        statut: 'OPEN',
        dateResolution: null,
        creePar: { id: utilisateurId },
        affecteA: null,
      });
    });

    it.each([
      ['priorité inconnue', { priorite: 'URGENT' }, 'priorite'],
      ['titre manquant', { titre: undefined }, 'titre'],
      ['description vide', { description: '  ' }, 'description'],
      ['serviceId manquant', { serviceId: undefined }, 'serviceId'],
    ])('400 : %s', async (_, champ, motCle) => {
      const res = await creer({ ...valide(), ...champ }).expect(400);
      expect(JSON.stringify(res.body.message)).toContain(motCle);
    });

    it('400 : un seul message par champ, le plus utile', async () => {
      const res = await creer({}).expect(400);
      expect(res.body.message).toEqual([
        'titre est obligatoire',
        'description est obligatoire',
        'priorite est obligatoire',
        'serviceId est obligatoire',
      ]);
    });

    it('400 : service inexistant, rien n’est créé', async () => {
      // Seulement les incidents de notre compte : les autres fichiers de test en créent en parallèle.
      const compter = async () =>
        (
          await db.query(`SELECT count(*) FROM incident WHERE cree_id = $1`, [
            utilisateurId,
          ])
        )[0].count;
      const avant = await compter();
      const res = await creer({ ...valide(), serviceId: 999999 }).expect(400);
      expect(res.body.message).toBe('Service 999999 inexistant');
      expect(await compter()).toBe(avant);
    });
  });

  describe('GET /api/incidents', () => {
    const lister = (query = '') =>
      http().get(`/api/incidents${query}`).set('Cookie', cookie).expect(200);

    beforeAll(async () => {
      await creer({ ...valide(), titre: 'Critique e2e', priorite: 'CRITICAL' });
      await creer({ ...valide(), titre: 'Basse e2e', priorite: 'LOW' });
    });

    it('liste les incidents, plus récents d’abord', async () => {
      const { body } = await lister(`?serviceId=${serviceId}`);
      expect(body.length).toBeGreaterThanOrEqual(2);
      expect(body[0].titre).toBe('Basse e2e');
      const dates = body.map((i: { dateCreation: string }) =>
        Date.parse(i.dateCreation),
      );
      expect(dates).toEqual([...dates].sort((a, b) => b - a));
    });

    it('filtre par service et priorité combinés', async () => {
      const { body } = await lister(
        `?serviceId=${serviceId}&priorite=CRITICAL`,
      );
      expect(body.map((i: { titre: string }) => i.titre)).toEqual([
        'Critique e2e',
      ]);
    });

    it('filtre par statut', async () => {
      const { body: ouverts } = await lister(
        `?serviceId=${serviceId}&statut=OPEN`,
      );
      expect(ouverts.length).toBeGreaterThanOrEqual(2);
      const { body: resolus } = await lister(
        `?serviceId=${serviceId}&statut=RESOLVED`,
      );
      expect(resolus).toEqual([]);
    });

    it.each(['?priorite=URGENT', '?statut=CLOSED', '?serviceId=abc'])(
      '400 : filtre invalide %s',
      async (query) => {
        await http()
          .get(`/api/incidents${query}`)
          .set('Cookie', cookie)
          .expect(400);
      },
    );
  });
});
