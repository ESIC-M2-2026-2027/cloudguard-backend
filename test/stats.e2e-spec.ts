import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { SESSION_COOKIE } from './../src/auth/auth.constants.js';
import type { StatsResponse } from './../src/stats/stats.service.js';

// TP2-04 · Indicateurs (GET /api/stats) contre la vraie base. Comptes et service de test
// créés au début, tout est supprimé à la fin. Les autres fichiers de test tournent en
// parallèle et créent leurs propres incidents : on ne compare donc jamais un total global
// à une valeur fixe, mais la ligne de NOTRE service et la présence de NOTRE incident.
describe('Indicateurs GET /api/stats (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let serviceId: number;
  const password = 'mot-de-passe-e2e';
  const nomService = 'Service e2e stats';
  const comptes = {
    admin: { email: 'e2e-stats-admin@cloudguard.test', role: 'ADMIN' },
    tech: { email: 'e2e-stats-tech@cloudguard.test', role: 'TECHNICIAN' },
    superviseur: { email: 'e2e-stats-sup@cloudguard.test', role: 'SUPERVISOR' },
  } as const;
  type Compte = keyof typeof comptes;
  const ids = {} as Record<Compte, number>;
  const cookies = {} as Record<Compte, string>;

  const http = () => request(app.getHttpServer());
  const stats = async (qui: Compte = 'superviseur'): Promise<StatsResponse> =>
    (await http().get('/api/stats').set('Cookie', cookies[qui]).expect(200))
      .body as StatsResponse;
  const modifier = (qui: Compte, id: number, corps: object) =>
    http()
      .patch(`/api/incidents/${id}`)
      .set('Cookie', cookies[qui])
      .send(corps)
      .expect(200);
  const notreService = (s: StatsResponse) =>
    s.parService.find((ligne) => ligne.serviceId === serviceId);
  const estCritiqueNonResolu = (s: StatsResponse, id: number) =>
    s.critiquesNonResolus.incidents.some((incident) => incident.id === id);
  const somme = (valeurs: Record<string, number>) =>
    Object.values(valeurs).reduce((a, b) => a + b, 0);

  const nettoyer = async () => {
    const emails = Object.values(comptes).map((c) => c.email);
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
    await db.query(`DELETE FROM utilisateur WHERE email = ANY($1)`, [emails]);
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

    const hash = await bcrypt.hash(password, 4);
    for (const [qui, { email, role }] of Object.entries(comptes)) {
      [{ id_utilisateur: ids[qui as Compte] }] = await db.query(
        `INSERT INTO utilisateur (nom, prenom, email, role, mot_de_passe)
         VALUES ('E2E', $1, $2, $3, $4) RETURNING id_utilisateur`,
        [qui, email, role, hash],
      );
      const res = await http()
        .post('/api/auth/login')
        .send({ email, password })
        .expect(200);
      cookies[qui as Compte] = (res.get('Set-Cookie') ?? [])
        .find((c) => c.startsWith(`${SESSION_COOKIE}=`))!
        .split(';')[0];
    }
    [{ id_service: serviceId }] = await db.query(
      `INSERT INTO service (nom, description) VALUES ($1, 'Service de test')
       RETURNING id_service`,
      [nomService],
    );
  });

  afterAll(async () => {
    await nettoyer();
    await app.close();
  });

  describe('droits (matrice TP2-01)', () => {
    it('sans session → 401', async () => {
      await http().get('/api/stats').expect(401);
    });

    it('TECHNICIAN → 403 (test n°10 de la matrice)', async () => {
      await http().get('/api/stats').set('Cookie', cookies.tech).expect(403);
    });

    it.each(['admin', 'superviseur'] as const)('%s → 200', async (qui) => {
      await stats(qui);
    });
  });

  it('renvoie toutes les catégories, même à 0, et des chiffres cohérents', async () => {
    const s = await stats();

    expect(Object.keys(s.parStatut).sort()).toEqual([
      'IN_PROGRESS',
      'OPEN',
      'RESOLVED',
    ]);
    expect(Object.keys(s.parPriorite).sort()).toEqual([
      'CRITICAL',
      'HIGH',
      'LOW',
      'MEDIUM',
    ]);
    expect(Object.keys(s.delaiMoyenResolutionHeures).sort()).toEqual([
      'CRITICAL',
      'HIGH',
      'LOW',
      'MEDIUM',
    ]);
    // Calcul dans une seule transaction : les répartitions retombent toujours sur le total.
    expect(somme(s.parStatut)).toBe(s.total);
    expect(somme(s.parPriorite)).toBe(s.total);
    expect(s.parService.reduce((a, l) => a + l.total, 0)).toBe(s.total);
    expect(s.critiquesNonResolus.nombre).toBe(
      s.critiquesNonResolus.incidents.length,
    );
    // Un service sans incident est affiché avec 0 (pas absent).
    expect(notreService(s)).toEqual({
      serviceId,
      nom: nomService,
      total: 0,
      nonResolus: 0,
    });
    expect(Number.isNaN(Date.parse(s.genereLe))).toBe(false);
  });

  it('avant / après : suit un incident CRITICAL de sa création à sa résolution', async () => {
    // Création : l'incident compte pour notre service et entre dans la liste d'alerte.
    const { body: incident } = await http()
      .post('/api/incidents')
      .set('Cookie', cookies.admin)
      .send({
        titre: 'Panne critique e2e stats',
        description: 'Description e2e',
        priorite: 'CRITICAL',
        serviceId,
      })
      .expect(201);
    const id = incident.id as number;

    let s = await stats();
    expect(notreService(s)).toMatchObject({ total: 1, nonResolus: 1 });
    expect(estCritiqueNonResolu(s, id)).toBe(true);
    expect(
      s.critiquesNonResolus.incidents.find((i) => i.id === id),
    ).toMatchObject({ titre: 'Panne critique e2e stats', statut: 'OPEN' });

    // Prise en charge : toujours non résolu, donc toujours dans l'alerte.
    await modifier('admin', id, { assigned_to: ids.tech });
    await modifier('tech', id, { statut: 'IN_PROGRESS' });
    s = await stats();
    expect(notreService(s)).toMatchObject({ total: 1, nonResolus: 1 });
    expect(
      s.critiquesNonResolus.incidents.find((i) => i.id === id),
    ).toMatchObject({ statut: 'IN_PROGRESS' });

    // Résolution : sort de l'alerte, reste compté dans le total du service, et un délai
    // de résolution CRITICAL devient calculable.
    await modifier('tech', id, { statut: 'RESOLVED' });
    s = await stats();
    expect(notreService(s)).toMatchObject({ total: 1, nonResolus: 0 });
    expect(estCritiqueNonResolu(s, id)).toBe(false);
    expect(s.parStatut.RESOLVED).toBeGreaterThanOrEqual(1);
    expect(s.delaiMoyenResolutionHeures.CRITICAL).toEqual(expect.any(Number));
  });
});
