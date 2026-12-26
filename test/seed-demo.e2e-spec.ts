import { Test } from '@nestjs/testing';
import { DataSource, In, QueryRunner } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { Historique } from './../src/database/entities/historique.entity.js';
import { Incident } from './../src/database/entities/incident.entity.js';
import { Service } from './../src/database/entities/service.entity.js';
import { Utilisateur } from './../src/database/entities/utilisateur.entity.js';
import { COMPTES, SERVICES } from './../src/database/seed-data.js';
import {
  chargerDemo,
  descriptionDe,
} from './../src/database/seed-demo-chargement.js';
import { INCIDENTS_DEMO } from './../src/database/seed-demo-data.js';

// Tout tourne dans une transaction annulée à la fin : la base n'est pas modifiée, même si
// les données de démonstration y sont déjà chargées.
describe('Seed de démonstration (e2e)', () => {
  let close: () => Promise<void>;
  let runner: QueryRunner;
  const demo = { description: In(INCIDENTS_DEMO.map(descriptionDe)) };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    close = () => module.close();
    runner = module.get(DataSource).createQueryRunner();
  });

  beforeEach(async () => {
    await runner.startTransaction();
    const { manager } = runner;
    await manager.upsert(Service, SERVICES, ['nom']);
    await manager.upsert(
      Utilisateur,
      COMPTES.map((compte) => ({ ...compte, motDePasse: 'hash' })),
      ['email'],
    );
    const ids = (await manager.findBy(Incident, demo)).map((i) => i.id);
    await manager.delete(Historique, { incident: { id: In(ids) } });
    await manager.delete(Incident, { id: In(ids) });
  });

  afterEach(() => runner.rollbackTransaction());

  afterAll(async () => {
    await runner.release();
    await close();
  });

  it('charge les incidents une seule fois et garde les modifications', async () => {
    const { manager } = runner;
    expect(await chargerDemo(manager)).toBe(INCIDENTS_DEMO.length);
    // Seulement nos incidents : les autres fichiers de test écrivent en parallèle.
    const historique = await manager.countBy(Historique, { incident: demo });
    expect(historique).toBeGreaterThan(INCIDENTS_DEMO.length);
    const [incident] = await manager.findBy(Incident, demo);
    await manager.update(Incident, incident.id, { titre: 'Modifié' });

    expect(await chargerDemo(manager)).toBe(0);
    expect(await manager.countBy(Incident, demo)).toBe(INCIDENTS_DEMO.length);
    expect(await manager.countBy(Historique, { incident: demo })).toBe(
      historique,
    );
    expect(
      await manager.findOneByOrFail(Incident, { id: incident.id }),
    ).toMatchObject({ titre: 'Modifié' });
  });

  it('enregistre les dates du scénario, pas celles du chargement', async () => {
    const { manager } = runner;
    await chargerDemo(manager);
    const [premier] = INCIDENTS_DEMO;
    const incident = await manager.findOneByOrFail(Incident, {
      description: descriptionDe(premier),
    });
    const heures = (a: Date, b: Date) =>
      (a.getTime() - b.getTime()) / 3_600_000;

    expect(heures(new Date(), incident.dateCreation)).toBeCloseTo(
      premier.ilYa,
      1,
    );
    expect(heures(incident.dateResolution!, incident.dateCreation)).toBeCloseTo(
      premier.resoluApres!,
      3,
    );
    expect(incident.dateMiseAJour).toEqual(incident.dateResolution);
  });

  it('demande de lancer le seed de base si un compte manque', async () => {
    const { manager } = runner;
    await manager.query(
      `UPDATE utilisateur SET email = 'absent@cloudguard.test'
       WHERE email = 'technicien2@cloudguard.test'`,
    );
    await expect(chargerDemo(manager)).rejects.toThrow('npm run seed');
  });
});
