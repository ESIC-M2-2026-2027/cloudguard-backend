import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import {
  PRIORITES,
  type Priorite,
  STATUTS,
  type Statut,
} from '../database/entities/incident.entity.js';

/** Incident critique non résolu, affiché dans la liste d'alerte du tableau de bord. */
export type IncidentCritique = {
  id: number;
  titre: string;
  statut: Statut;
  dateCreation: Date;
};

export type StatsParService = {
  serviceId: number;
  nom: string;
  total: number;
  nonResolus: number;
};

/** Réponse de GET /api/stats (TP2-04). Tous les chiffres sont recalculés depuis la base. */
export type StatsResponse = {
  /** Indicateur 1 : nombre total d'incidents. */
  total: number;
  /** Indicateur 3 : les 3 statuts, toujours présents (0 si aucun incident). */
  parStatut: Record<Statut, number>;
  /** Indicateur 2 : les 4 priorités, toujours présentes (0 si aucun incident). */
  parPriorite: Record<Priorite, number>;
  /** Indicateur 4 : incidents CRITICAL au statut OPEN ou IN_PROGRESS, plus ancien d'abord. */
  critiquesNonResolus: { nombre: number; incidents: IncidentCritique[] };
  /** Indicateur 5 : tous les services, y compris ceux sans incident. */
  parService: StatsParService[];
  /** Indicateur 6 : délai moyen en heures ; null tant qu'aucun incident n'est résolu. */
  delaiMoyenResolutionHeures: Record<Priorite, number | null>;
  /** Heure du calcul : prouve que les chiffres sont calculés à la demande. */
  genereLe: string;
};

// Les requêtes reprennent la spécification des indicateurs (TP2-04). Les listes fixes
// (VALUES) garantissent que chaque statut et chaque priorité apparaît, même à 0.

const SQL_TOTAL = `SELECT COUNT(*)::int AS total FROM incident`;

const SQL_PAR_STATUT = `
  SELECT s.statut, COUNT(i.id_incident)::int AS nombre
  FROM (VALUES ('OPEN'), ('IN_PROGRESS'), ('RESOLVED')) AS s(statut)
  LEFT JOIN incident i ON i.statut = s.statut
  GROUP BY s.statut`;

const SQL_PAR_PRIORITE = `
  SELECT p.priorite, COUNT(i.id_incident)::int AS nombre
  FROM (VALUES ('LOW'), ('MEDIUM'), ('HIGH'), ('CRITICAL')) AS p(priorite)
  LEFT JOIN incident i ON i.priorite = p.priorite
  GROUP BY p.priorite`;

const SQL_CRITIQUES = `
  SELECT id_incident AS id, titre, statut, date_creation AS "dateCreation"
  FROM incident
  WHERE priorite = 'CRITICAL'
    AND statut <> 'RESOLVED'
  ORDER BY date_creation`;

// Le filtre « non résolus » est dans le FILTER, pas dans un WHERE : un WHERE ferait
// disparaître les services dont tous les incidents sont résolus.
const SQL_PAR_SERVICE = `
  SELECT s.id_service AS "serviceId",
         s.nom,
         COUNT(i.id_incident)::int AS total,
         (COUNT(i.id_incident) FILTER (WHERE i.statut <> 'RESOLVED'))::int AS "nonResolus"
  FROM service s
  LEFT JOIN incident i ON i.id_service = s.id_service
  GROUP BY s.id_service, s.nom
  ORDER BY total DESC, s.nom`;

const SQL_DELAI = `
  SELECT p.priorite,
         ROUND(AVG(EXTRACT(EPOCH FROM (i.date_resolution - i.date_creation)) / 3600), 1)::float8
           AS heures
  FROM (VALUES ('LOW'), ('MEDIUM'), ('HIGH'), ('CRITICAL')) AS p(priorite)
  LEFT JOIN incident i ON i.priorite = p.priorite
                      AND i.statut = 'RESOLVED'
  GROUP BY p.priorite`;

@Injectable()
export class StatsService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * Calcule tous les indicateurs dans une seule transaction REPEATABLE READ : les requêtes
   * voient la base au même instant, donc les chiffres sont cohérents entre eux (la somme
   * des statuts est toujours égale au total, même si un incident change pendant le calcul).
   */
  async calculer(): Promise<StatsResponse> {
    return this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      const [{ total }] = await lire<{ total: number }>(manager, SQL_TOTAL);

      const parStatut = zeros(STATUTS, 0);
      for (const { statut, nombre } of await lire<{
        statut: Statut;
        nombre: number;
      }>(manager, SQL_PAR_STATUT)) {
        parStatut[statut] = nombre;
      }

      const parPriorite = zeros(PRIORITES, 0);
      for (const { priorite, nombre } of await lire<{
        priorite: Priorite;
        nombre: number;
      }>(manager, SQL_PAR_PRIORITE)) {
        parPriorite[priorite] = nombre;
      }

      const critiques = await lire<IncidentCritique>(manager, SQL_CRITIQUES);
      const parService = await lire<StatsParService>(manager, SQL_PAR_SERVICE);

      const delai = zeros<Priorite, number | null>(PRIORITES, null);
      for (const { priorite, heures } of await lire<{
        priorite: Priorite;
        heures: number | null;
      }>(manager, SQL_DELAI)) {
        delai[priorite] = heures;
      }

      return {
        total,
        parStatut,
        parPriorite,
        critiquesNonResolus: { nombre: critiques.length, incidents: critiques },
        parService,
        delaiMoyenResolutionHeures: delai,
        genereLe: new Date().toISOString(),
      };
    });
  }
}

/** Exécute une requête SQL en lecture et type ses lignes. */
async function lire<T>(manager: EntityManager, sql: string): Promise<T[]> {
  return (await manager.query(sql)) as T[];
}

/** Objet avec une clé par valeur autorisée, toutes initialisées à la même valeur. */
function zeros<K extends string, V>(
  cles: readonly K[],
  valeur: V,
): Record<K, V> {
  return Object.fromEntries(cles.map((cle) => [cle, valeur])) as Record<K, V>;
}
