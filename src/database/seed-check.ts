import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module.js';
import { controlerQualite, repartition } from './controle-qualite.js';
import { Historique } from './entities/historique.entity.js';
import { Incident, PRIORITES, STATUTS } from './entities/incident.entity.js';
import { Service } from './entities/service.entity.js';
import { Utilisateur } from './entities/utilisateur.entity.js';
import type { EvenementJeu, IncidentJeu } from './jeu-synthetique.js';

// Contrôle qualité du contenu réel de la base (lecture seule), incidents saisis à la main
// compris. Code de sortie 1 s'il y a une anomalie.
async function verifier() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const { manager } = app.get(DataSource);
    const services = await manager.find(Service);
    const comptes = await manager.find(Utilisateur);
    const lignes = await manager.find(Historique, {
      relations: { incident: true, changePar: true },
      order: { date: 'ASC', id: 'ASC' },
    });
    const historiques = new Map<number, EvenementJeu[]>();
    for (const l of lignes) {
      const evenements = historiques.get(l.incident.id) ?? [];
      evenements.push({
        action: l.action as EvenementJeu['action'],
        ancienneValeur: l.ancienneValeur,
        nouvelleValeur: l.nouvelleValeur,
        date: l.date,
        auteur: l.changePar.email,
      });
      historiques.set(l.incident.id, evenements);
    }
    const enBase = await manager.find(Incident, {
      relations: { service: true, creePar: true, affecteA: true },
    });
    const incidents: IncidentJeu[] = enBase.map((i) => ({
      titre: i.titre,
      description: i.description,
      priorite: i.priorite,
      statut: i.statut,
      dateCreation: i.dateCreation,
      dateResolution: i.dateResolution,
      dateMiseAJour: i.dateMiseAJour,
      service: i.service.nom,
      creePar: i.creePar.email,
      affecteA: i.affecteA?.email ?? null,
      historique: historiques.get(i.id) ?? [],
    }));

    const afficher = (cles: readonly string[], valeurs: string[]) => {
      const total = repartition(valeurs);
      return cles.map((c) => `${c} ${total[c] ?? 0}`).join(', ');
    };
    console.log(
      `${services.length} services, ${comptes.length} comptes, ${incidents.length} incidents, ${lignes.length} lignes d'historique.`,
    );
    console.log(
      `Priorités : ${afficher(
        PRIORITES,
        incidents.map((i) => i.priorite),
      )}`,
    );
    console.log(
      `Statuts   : ${afficher(
        STATUTS,
        incidents.map((i) => i.statut),
      )}`,
    );

    const anomalies = controlerQualite(
      { services, comptes, incidents },
      new Date(),
    );
    for (const a of anomalies) console.error(`- ${a}`);
    console.log(
      anomalies.length
        ? `Contrôle qualité : ${anomalies.length} anomalie(s).`
        : 'Contrôle qualité : aucune anomalie.',
    );
    if (anomalies.length) process.exitCode = 1;
  } finally {
    await app.close();
  }
}

await verifier();
