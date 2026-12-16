import { Test } from '@nestjs/testing';
import { DataSource, QueryRunner } from 'typeorm';
import { AppModule } from './../src/app.module.js';

// Vérifie les contraintes du MLD directement en SQL. Chaque test tourne dans une
// transaction annulée à la fin : la base n'est pas modifiée.
describe('Schéma de la base (e2e)', () => {
  let close: () => Promise<void>;
  let runner: QueryRunner;
  let utilisateurId: number;
  let serviceId: number;

  const insererUtilisateur = (email: string, role = 'ADMIN') =>
    runner.query(
      `INSERT INTO utilisateur (nom, prenom, email, role, mot_de_passe)
       VALUES ('Test', 'Test', $1, $2, 'hash') RETURNING id_utilisateur`,
      [email, role],
    );

  const insererIncident = (valeurs: Record<string, unknown> = {}) => {
    const ligne: Record<string, unknown> = {
      titre: 'Panne fictive',
      description: 'Description fictive',
      priorite: 'HIGH',
      cree_id: utilisateurId,
      id_service: serviceId,
      ...valeurs,
    };
    const colonnes = Object.keys(ligne);
    return runner.query(
      `INSERT INTO incident (${colonnes.join(', ')})
       VALUES (${colonnes.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
      Object.values(ligne),
    );
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    close = () => module.close();
    runner = module.get(DataSource).createQueryRunner();
  });

  beforeEach(async () => {
    await runner.startTransaction();
    const [utilisateur] = await insererUtilisateur('e2e@cloudguard.test');
    const [service] = await runner.query(
      `INSERT INTO service (nom) VALUES ('Service e2e') RETURNING id_service`,
    );
    utilisateurId = utilisateur.id_utilisateur;
    serviceId = service.id_service;
  });

  afterEach(() => runner.rollbackTransaction());

  afterAll(async () => {
    await runner.release();
    await close();
  });

  it('crée un incident OPEN, daté, sans affectation ni résolution', async () => {
    const [incident] = await insererIncident();
    expect(incident).toMatchObject({
      statut: 'OPEN',
      affecte_id: null,
      date_resolution: null,
    });
    expect(incident.date_creation).toBeInstanceOf(Date);
    expect(incident.date_mise_a_jour).toBeInstanceOf(Date);
  });

  // Codes PostgreSQL : 23514 CHECK, 23502 NOT NULL, 23503 clé étrangère, 23505 UNIQUE.
  it.each([
    ['priorité inconnue', { priorite: 'URGENT' }, '23514'],
    ['statut inconnu', { statut: 'CLOSED' }, '23514'],
    ['titre manquant', { titre: null }, '23502'],
    ['description manquante', { description: null }, '23502'],
    ['déclarant manquant', { cree_id: null }, '23502'],
    ['service manquant', { id_service: null }, '23502'],
    ['déclarant inexistant', { cree_id: -1 }, '23503'],
    ['technicien inexistant', { affecte_id: -1 }, '23503'],
    ['service inexistant', { id_service: -1 }, '23503'],
  ])('refuse un incident : %s', async (_cas, valeurs, code) => {
    await expect(insererIncident(valeurs)).rejects.toMatchObject({ code });
  });

  it('refuse un rôle inconnu', async () => {
    await expect(
      insererUtilisateur('autre@cloudguard.test', 'ROOT'),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('refuse un email déjà utilisé', async () => {
    await expect(
      insererUtilisateur('e2e@cloudguard.test'),
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('refuse un nom de service déjà utilisé', async () => {
    await expect(
      runner.query(`INSERT INTO service (nom) VALUES ('Service e2e')`),
    ).rejects.toMatchObject({ code: '23505' });
  });

  it("enregistre une ligne d'historique et exige un incident existant", async () => {
    const [incident] = await insererIncident();
    const inserer = (incidentId: number) =>
      runner.query(
        `INSERT INTO historique (action, nouvelle_valeur, id_incident, change_par_id)
         VALUES ('CREATION', 'OPEN', $1, $2) RETURNING *`,
        [incidentId, utilisateurId],
      );
    const [ligne] = await inserer(incident.id_incident);
    expect(ligne.date).toBeInstanceOf(Date);
    expect(ligne.ancienne_valeur).toBeNull();
    await expect(inserer(-1)).rejects.toMatchObject({ code: '23503' });
  });
});
