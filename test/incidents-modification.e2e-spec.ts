import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { SESSION_COOKIE } from './../src/auth/auth.constants.js';

// TP2-02 · Fiche incident (GET /api/incidents/:id) et modification selon le rôle
// (PATCH /api/incidents/:id), contre la vraie base. Comptes et service de test créés au
// début, tout est supprimé à la fin.
describe('Fiche et modification d’un incident (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let serviceId: number;
  const password = 'mot-de-passe-e2e';
  const nomService = 'Service e2e modification';
  const comptes = {
    admin: { email: 'e2e-modif-admin@cloudguard.test', role: 'ADMIN' },
    tech: { email: 'e2e-modif-tech@cloudguard.test', role: 'TECHNICIAN' },
    autreTech: { email: 'e2e-modif-tech2@cloudguard.test', role: 'TECHNICIAN' },
    superviseur: { email: 'e2e-modif-sup@cloudguard.test', role: 'SUPERVISOR' },
  } as const;
  type Compte = keyof typeof comptes;
  const ids = {} as Record<Compte, number>;
  const cookies = {} as Record<Compte, string>;

  const http = () => request(app.getHttpServer());
  const fiche = (qui: Compte, id: number | string) =>
    http().get(`/api/incidents/${id}`).set('Cookie', cookies[qui]);
  const modifier = (qui: Compte, id: number | string, corps: object) =>
    http()
      .patch(`/api/incidents/${id}`)
      .set('Cookie', cookies[qui])
      .send(corps);

  /** Nouvel incident OPEN, déclaré par l'admin, éventuellement déjà affecté. */
  const nouvelIncident = async (affecteA?: Compte): Promise<number> => {
    const { body } = await http()
      .post('/api/incidents')
      .set('Cookie', cookies.admin)
      .send({
        titre: 'Incident e2e',
        description: 'Description e2e',
        priorite: 'MEDIUM',
        serviceId,
      })
      .expect(201);
    if (affecteA) {
      await modifier('admin', body.id, { assigned_to: ids[affecteA] }).expect(
        200,
      );
    }
    return body.id;
  };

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

  describe('sans session → 401', () => {
    it.each(['GET', 'PATCH'])('%s /api/incidents/:id', async (methode) => {
      const req =
        methode === 'GET'
          ? http().get('/api/incidents/1')
          : http().patch('/api/incidents/1').send({ priorite: 'LOW' });
      await req.expect(401);
    });
  });

  it('GET /api/incidents/:id/history : historique seul, 401 sans session, 404 si inconnu', async () => {
    const id = await nouvelIncident('tech');
    const { body } = await http()
      .get(`/api/incidents/${id}/history`)
      .set('Cookie', cookies.superviseur)
      .expect(200);
    expect(body.map((h: { action: string }) => h.action)).toEqual([
      'CREATION',
      'AFFECTATION',
    ]);
    expect(body[1]).toMatchObject({
      ancienneValeur: null,
      nouvelleValeur: 'tech E2E',
      changePar: { id: ids.admin },
    });

    await http().get(`/api/incidents/${id}/history`).expect(401);
    await http()
      .get('/api/incidents/999999/history')
      .set('Cookie', cookies.admin)
      .expect(404);
  });

  it('POST /api/incidents : réservé à ADMIN et TECHNICIAN, 403 pour SUPERVISOR', async () => {
    const corps = {
      titre: 'Incident e2e',
      description: 'Description e2e',
      priorite: 'LOW',
      serviceId,
    };
    const res = await http()
      .post('/api/incidents')
      .set('Cookie', cookies.superviseur)
      .send(corps)
      .expect(403);
    expect(res.body.message).toBe('Action non autorisée pour votre rôle');
    await http()
      .post('/api/incidents')
      .set('Cookie', cookies.tech)
      .send(corps)
      .expect(201);
  });

  describe('GET /api/incidents/:id', () => {
    it('renvoie la fiche, son historique et les actions permises', async () => {
      const id = await nouvelIncident();
      const { body } = await fiche('admin', id).expect(200);

      expect(body).toMatchObject({
        id,
        statut: 'OPEN',
        service: { id: serviceId, nom: nomService },
        affecteA: null,
        historique: [
          {
            action: 'CREATION',
            ancienneValeur: null,
            nouvelleValeur: 'OPEN',
            changePar: { id: ids.admin },
          },
        ],
        actions: {
          statutsSuivants: [],
          peutAffecter: true,
          peutChangerPriorite: true,
        },
      });
      expect(JSON.stringify(body)).not.toContain('@'); // pas d'email exposé
    });

    it('les actions dépendent de l’utilisateur connecté', async () => {
      const id = await nouvelIncident('tech');
      const actions = async (qui: Compte) =>
        (await fiche(qui, id).expect(200)).body.actions;

      expect(await actions('tech')).toEqual({
        statutsSuivants: ['IN_PROGRESS'],
        peutAffecter: false,
        peutChangerPriorite: false,
      });
      expect((await actions('autreTech')).statutsSuivants).toEqual([]);
      expect((await actions('superviseur')).statutsSuivants).toEqual([]);
    });

    it('404 si l’incident n’existe pas, 400 si l’id n’est pas un entier', async () => {
      await fiche('admin', 999999).expect(404);
      const res = await fiche('admin', 'abc').expect(400);
      expect(res.body.message).toBe('id doit être un entier');
    });
  });

  describe('PATCH /api/incidents/:id · cycle OPEN → IN_PROGRESS → RESOLVED', () => {
    it('affectation par l’admin, puis traitement par le technicien affecté', async () => {
      const id = await nouvelIncident();

      const affecte = await modifier('admin', id, {
        assigned_to: ids.tech,
        priorite: 'CRITICAL',
      }).expect(200);
      expect(affecte.body).toMatchObject({
        statut: 'OPEN',
        priorite: 'CRITICAL',
        affecteA: { id: ids.tech, prenom: 'tech' },
      });

      const enCours = await modifier('tech', id, {
        statut: 'IN_PROGRESS',
      }).expect(200);
      expect(enCours.body).toMatchObject({
        statut: 'IN_PROGRESS',
        dateResolution: null,
      });

      const resolu = await modifier('tech', id, { statut: 'RESOLVED' }).expect(
        200,
      );
      expect(resolu.body.statut).toBe('RESOLVED');
      expect(Date.parse(resolu.body.dateResolution)).toBeGreaterThanOrEqual(
        Date.parse(resolu.body.dateCreation),
      );
      expect(resolu.body.actions).toEqual({
        statutsSuivants: [],
        peutAffecter: false,
        peutChangerPriorite: false,
      });
    });

    it('écrit une ligne d’historique par champ modifié, avec son auteur', async () => {
      const id = await nouvelIncident();
      await modifier('admin', id, {
        assigned_to: ids.tech,
        priorite: 'HIGH',
      }).expect(200);
      await modifier('tech', id, { statut: 'IN_PROGRESS' }).expect(200);

      const lignes = await db.query(
        `SELECT action, ancienne_valeur, nouvelle_valeur, change_par_id
         FROM historique WHERE id_incident = $1 ORDER BY id_historique`,
        [id],
      );
      expect(lignes).toEqual([
        {
          action: 'CREATION',
          ancienne_valeur: null,
          nouvelle_valeur: 'OPEN',
          change_par_id: ids.admin,
        },
        {
          action: 'AFFECTATION',
          ancienne_valeur: null,
          nouvelle_valeur: 'tech E2E',
          change_par_id: ids.admin,
        },
        {
          action: 'CHANGEMENT_PRIORITE',
          ancienne_valeur: 'MEDIUM',
          nouvelle_valeur: 'HIGH',
          change_par_id: ids.admin,
        },
        {
          action: 'CHANGEMENT_STATUT',
          ancienne_valeur: 'OPEN',
          nouvelle_valeur: 'IN_PROGRESS',
          change_par_id: ids.tech,
        },
      ]);
    });

    it('une valeur identique ne crée pas de ligne d’historique', async () => {
      const id = await nouvelIncident();
      await modifier('admin', id, { priorite: 'MEDIUM' }).expect(200);
      const [{ count }] = await db.query(
        `SELECT count(*)::int AS count FROM historique WHERE id_incident = $1`,
        [id],
      );
      expect(count).toBe(1); // seulement CREATION
    });
  });

  describe('PATCH · droits selon le rôle (403)', () => {
    it('un technicien ne peut pas modifier l’incident d’un autre technicien', async () => {
      const id = await nouvelIncident('tech');
      const res = await modifier('autreTech', id, {
        statut: 'IN_PROGRESS',
      }).expect(403);
      expect(res.body.message).toBe('Action non autorisée pour votre rôle');

      const { body } = await fiche('admin', id).expect(200);
      expect(body.statut).toBe('OPEN'); // rien n'a changé
      expect(body.historique).toHaveLength(2); // CREATION + AFFECTATION
    });

    it.each<[string, Compte, object]>([
      ['un technicien ne peut pas s’affecter', 'tech', { assigned_to: 0 }],
      ['un technicien ne change pas la priorité', 'tech', { priorite: 'LOW' }],
      [
        'un superviseur ne change pas le statut',
        'superviseur',
        { statut: 'IN_PROGRESS' },
      ],
      ['un superviseur n’affecte pas', 'superviseur', { assigned_to: 0 }],
      [
        'un superviseur ne change pas la priorité',
        'superviseur',
        { priorite: 'LOW' },
      ],
    ])('%s', async (_, qui, corps) => {
      const id = await nouvelIncident('tech');
      const valeurs = { ...corps } as Record<string, unknown>;
      if (valeurs.assigned_to === 0) valeurs.assigned_to = ids[qui];
      await modifier(qui, id, valeurs).expect(403);
    });

    it('GET /api/techniciens est réservé à l’admin, sans email', async () => {
      const { body } = await http()
        .get('/api/techniciens')
        .set('Cookie', cookies.admin)
        .expect(200);
      expect(body).toContainEqual({ id: ids.tech, nom: 'E2E', prenom: 'tech' });
      expect(body.map((t: { id: number }) => t.id)).not.toContain(
        ids.superviseur,
      );
      expect(JSON.stringify(body)).not.toContain('@');

      for (const qui of ['tech', 'superviseur'] as const) {
        await http()
          .get('/api/techniciens')
          .set('Cookie', cookies[qui])
          .expect(403);
      }
    });
  });

  describe('PATCH · valeurs et transitions refusées (400)', () => {
    it.each<[string, object, string]>([
      ['statut inconnu', { statut: 'CLOSED' }, 'statut doit valoir'],
      ['priorité inconnue', { priorite: 'URGENT' }, 'priorite doit valoir'],
      ['assigned_to texte', { assigned_to: 'abc' }, 'assigned_to doit être'],
      ['corps vide', {}, 'Aucune modification'],
      [
        'champ non modifiable seul',
        { titre: 'Nouveau titre' },
        'Aucune modification',
      ],
      [
        'affecter à un non-technicien',
        { assigned_to: -1 },
        'technicien inexistant',
      ],
      [
        'prise en charge sans affectation',
        { statut: 'IN_PROGRESS' },
        'Affectez',
      ],
      [
        'saut OPEN → RESOLVED',
        { statut: 'RESOLVED' },
        'Transition OPEN → RESOLVED',
      ],
    ])('%s', async (_, corps, message) => {
      const id = await nouvelIncident();
      const valeurs = { ...corps } as Record<string, unknown>;
      if (valeurs.assigned_to === -1) valeurs.assigned_to = ids.superviseur;
      const res = await modifier('admin', id, valeurs).expect(400);
      expect(JSON.stringify(res.body.message)).toContain(message);
    });

    it('retour en arrière et désaffectation d’un incident en cours refusés', async () => {
      const id = await nouvelIncident('tech');
      await modifier('tech', id, { statut: 'IN_PROGRESS' }).expect(200);

      await modifier('tech', id, { statut: 'OPEN' }).expect(400);
      const res = await modifier('admin', id, { assigned_to: null }).expect(
        400,
      );
      expect(res.body.message).toContain('doit rester affecté');
    });

    it('un incident résolu ne peut plus être modifié', async () => {
      const id = await nouvelIncident('tech');
      await modifier('tech', id, { statut: 'IN_PROGRESS' }).expect(200);
      await modifier('tech', id, { statut: 'RESOLVED' }).expect(200);

      const res = await modifier('admin', id, { priorite: 'LOW' }).expect(400);
      expect(res.body.message).toBe(
        'Incident résolu : il ne peut plus être modifié',
      );
    });

    it('404 sur un incident inexistant', async () => {
      await modifier('admin', 999999, { priorite: 'LOW' }).expect(404);
    });
  });
});
