import { NestFactory } from '@nestjs/core';
import bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module.js';
import { controlerQualite } from './controle-qualite.js';
import { Historique } from './entities/historique.entity.js';
import { Incident } from './entities/incident.entity.js';
import { Service } from './entities/service.entity.js';
import { Utilisateur } from './entities/utilisateur.entity.js';
import { genererIncidents, REPERE_SQL } from './jeu-synthetique.js';
import { COMPTES, SERVICES } from './seed-data.js';

// Insère les données fictives. Relançable sans doublon : les services (par nom) et les
// comptes (par email) déjà présents sont remis à leur valeur de départ, mot de passe compris.
// Les incidents du jeu (repère [SYN-0001] en fin de description) sont supprimés puis recréés ;
// les incidents saisis dans l'application ne sont pas touchés.
async function seed() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Seed interdit en production : comptes de test.');
  }
  const motDePasse = process.env.SEED_PASSWORD;
  if (!motDePasse) {
    throw new Error('Définir SEED_PASSWORD dans .env avant de lancer le seed.');
  }

  const incidents = genererIncidents();
  const anomalies = controlerQualite(
    { services: SERVICES, comptes: COMPTES, incidents },
    new Date(),
  );
  if (anomalies.length) {
    throw new Error(`Jeu de données refusé :\n- ${anomalies.join('\n- ')}`);
  }

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const comptes = await Promise.all(
      COMPTES.map(async (compte) => ({
        ...compte,
        motDePasse: await bcrypt.hash(motDePasse, 12),
      })),
    );
    await app.get(DataSource).transaction(async (manager) => {
      await manager.upsert(Service, SERVICES, ['nom']);
      await manager.upsert(Utilisateur, comptes, ['email']);

      const services = new Map(
        (await manager.find(Service)).map((s) => [s.nom, s]),
      );
      const utilisateurs = new Map(
        (await manager.find(Utilisateur)).map((u) => [u.email, u]),
      );

      await manager.query(
        `DELETE FROM historique WHERE id_incident IN
           (SELECT id_incident FROM incident WHERE description ~ $1)`,
        [REPERE_SQL],
      );
      await manager.query(`DELETE FROM incident WHERE description ~ $1`, [
        REPERE_SQL,
      ]);

      for (const { historique, ...incident } of incidents) {
        const cree = await manager.save(
          manager.create(Incident, {
            ...incident,
            service: services.get(incident.service),
            creePar: utilisateurs.get(incident.creePar),
            affecteA: incident.affecteA
              ? utilisateurs.get(incident.affecteA)
              : null,
          }),
        );
        await manager.insert(
          Historique,
          historique.map(({ auteur, ...evenement }) => ({
            ...evenement,
            incident: cree,
            changePar: utilisateurs.get(auteur),
          })),
        );
      }
    });
    console.log(
      `Seed terminé : ${SERVICES.length} services, ${COMPTES.length} comptes, ${incidents.length} incidents.`,
    );
  } finally {
    await app.close();
  }
}

await seed();
