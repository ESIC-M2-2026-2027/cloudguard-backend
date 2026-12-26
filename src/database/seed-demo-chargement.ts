import { type EntityManager, In } from 'typeorm';
import { Historique } from './entities/historique.entity.js';
import { Incident } from './entities/incident.entity.js';
import { Service } from './entities/service.entity.js';
import { Utilisateur } from './entities/utilisateur.entity.js';
import {
  type Acteur,
  EMAILS,
  etapesDe,
  type IncidentDemo,
  INCIDENTS_DEMO,
  statutDe,
} from './seed-demo-data.js';

const HEURE_MS = 3_600_000;

/** La référence rend la description unique : elle sert de clé pour éviter les doublons. */
export const descriptionDe = (i: IncidentDemo) =>
  `${i.description} (Donnée de démonstration ${i.ref})`;

/**
 * Ajoute les incidents de démonstration absents de la base, avec leur historique. Ceux déjà
 * présents ne sont pas touchés, même s'ils ont été modifiés dans l'application.
 * À appeler dans une transaction. Renvoie le nombre d'incidents ajoutés.
 */
export async function chargerDemo(manager: EntityManager): Promise<number> {
  // Deux chargements simultanés s'attendent, au lieu d'insérer chacun les mêmes incidents.
  await manager.query(
    `SELECT pg_advisory_xact_lock(hashtext('cloudguard-seed-demo'))`,
  );

  const utilisateurs = await manager.findBy(Utilisateur, {
    email: In(Object.values(EMAILS)),
  });
  const services = await manager.find(Service);
  const acteur = (cle: Acteur) =>
    trouver(utilisateurs, (u) => u.email === EMAILS[cle], EMAILS[cle]);

  const presents = new Set(
    (
      await manager.find(Incident, {
        select: { id: true, description: true },
        where: { description: In(INCIDENTS_DEMO.map(descriptionDe)) },
      })
    ).map((i) => i.description),
  );
  const absents = INCIDENTS_DEMO.filter((i) => !presents.has(descriptionDe(i)))
    // Du plus ancien au plus récent : les identifiants suivent l'ordre des dates.
    .sort((a, b) => b.ilYa - a.ilYa);

  const maintenant = Date.now();
  for (const demo of absents) {
    const creation = maintenant - demo.ilYa * HEURE_MS;
    const dateApres = (heures: number) =>
      new Date(creation + heures * HEURE_MS);
    const etapes = etapesDe(demo);

    const incident = await manager.save(
      manager.create(Incident, {
        titre: demo.titre,
        description: descriptionDe(demo),
        priorite: demo.priorite,
        statut: statutDe(demo),
        dateCreation: dateApres(0),
        dateResolution:
          demo.resoluApres === undefined ? null : dateApres(demo.resoluApres),
        dateMiseAJour: dateApres(etapes[etapes.length - 1].apres),
        service: trouver(services, (s) => s.nom === demo.service, demo.service),
        creePar: acteur(demo.declarant),
        affecteA: demo.technicien ? acteur(demo.technicien) : null,
      }),
    );
    await manager.save(
      etapes.map((etape) =>
        manager.create(Historique, {
          action: etape.action,
          date: dateApres(etape.apres),
          ancienneValeur: etape.ancienne,
          nouvelleValeur:
            etape.action === 'AFFECTATION'
              ? nomComplet(acteur(etape.nouvelle as Acteur))
              : etape.nouvelle,
          incident,
          changePar: acteur(etape.auteur),
        }),
      ),
    );
  }
  return absents.length;
}

const nomComplet = (u: Utilisateur) => `${u.prenom} ${u.nom}`;

function trouver<T>(liste: T[], test: (x: T) => boolean, nom: string): T {
  const trouve = liste.find(test);
  if (!trouve) {
    throw new Error(`« ${nom} » absent : lancer d'abord « npm run seed ».`);
  }
  return trouve;
}
