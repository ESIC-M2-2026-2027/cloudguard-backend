import { STATUT_SUIVANT } from '../incidents/incident-regles.js';
import { PRIORITES, type Statut, STATUTS } from './entities/incident.entity.js';
import { ROLES } from './entities/utilisateur.entity.js';
import type { CompteJeu, IncidentJeu } from './jeu-synthetique.js';

export type JeuDeDonnees = {
  services: { nom: string }[];
  comptes: CompteJeu[];
  incidents: IncidentJeu[];
};

const doublons = (valeurs: string[]) => [
  ...new Set(valeurs.filter((v, i) => valeurs.indexOf(v) !== i)),
];

/**
 * Contrôle qualité (TP2-05) : renvoie la liste des anomalies, vide si tout est correct.
 * Utilisé avant l'insertion (seed), puis sur le contenu réel de la base (seed:check).
 */
export function controlerQualite(
  { services, comptes, incidents }: JeuDeDonnees,
  maintenant: Date,
): string[] {
  const anomalies: string[] = [];
  const roles = new Map(comptes.map((c) => [c.email, c.role]));
  const nomsServices = new Set(services.map((s) => s.nom));

  // 1. Doublons.
  for (const nom of doublons(services.map((s) => s.nom.toLowerCase()))) {
    anomalies.push(`service en double : ${nom}`);
  }
  for (const email of doublons(comptes.map((c) => c.email.toLowerCase()))) {
    anomalies.push(`email en double : ${email}`);
  }
  // Un même problème peut revenir plus tard : doublon = même service, même titre, même jour.
  const cles = incidents.map((i) =>
    [
      i.service,
      i.titre.trim().toLowerCase(),
      i.dateCreation.toISOString().slice(0, 10),
    ].join(' | '),
  );
  for (const cle of doublons(cles)) {
    anomalies.push(`incident en double : ${cle}`);
  }

  for (const c of comptes) {
    if (!ROLES.includes(c.role)) {
      anomalies.push(`${c.email} : rôle inconnu ${c.role}`);
    }
  }

  for (const i of incidents) {
    const verifier = (correct: boolean, probleme: string) => {
      if (!correct) anomalies.push(`« ${i.titre} » : ${probleme}`);
    };

    // 2. Valeurs autorisées.
    verifier(
      i.titre.trim() !== '' && i.titre.length <= 200,
      'titre vide ou trop long',
    );
    verifier(i.description.trim() !== '', 'description vide');
    verifier(PRIORITES.includes(i.priorite), `priorité inconnue ${i.priorite}`);
    verifier(STATUTS.includes(i.statut), `statut inconnu ${i.statut}`);
    verifier(nomsServices.has(i.service), 'service inconnu');

    // 3. Utilisateurs : rôles de la matrice des droits (TP2-01).
    verifier(
      ['ADMIN', 'TECHNICIAN'].includes(roles.get(i.creePar) ?? ''),
      'déclarant non autorisé',
    );
    verifier(
      i.affecteA === null || roles.get(i.affecteA) === 'TECHNICIAN',
      'affecté à un utilisateur non technicien',
    );
    verifier(
      i.statut === 'OPEN' || i.affecteA !== null,
      `${i.statut} sans technicien affecté`,
    );

    // 4. Dates cohérentes.
    verifier(
      (i.statut === 'RESOLVED') === (i.dateResolution !== null),
      'date de résolution incohérente avec le statut',
    );
    verifier(
      i.dateResolution === null || i.dateResolution >= i.dateCreation,
      'résolu avant sa création',
    );
    verifier(
      i.dateMiseAJour >= i.dateCreation,
      'mise à jour antérieure à la création',
    );
    verifier(
      [i.dateCreation, i.dateMiseAJour, i.dateResolution].every(
        (d) => d === null || d <= maintenant,
      ),
      'date dans le futur',
    );

    // 5. Historique : complet, dans l'ordre, et menant à l'état actuel.
    const { historique } = i;
    verifier(
      historique[0]?.action === 'CREATION' &&
        historique.filter((e) => e.action === 'CREATION').length === 1,
      'historique sans création unique en premier',
    );
    verifier(
      historique.every((e, n) => n === 0 || e.date >= historique[n - 1].date),
      'historique dans le désordre',
    );
    let statut: Statut = 'OPEN';
    for (const e of historique) {
      if (e.action !== 'CHANGEMENT_STATUT') continue;
      verifier(
        e.ancienneValeur === statut &&
          e.nouvelleValeur === STATUT_SUIVANT[statut],
        `transition interdite ${e.ancienneValeur} → ${e.nouvelleValeur}`,
      );
      statut = e.nouvelleValeur as Statut;
    }
    verifier(statut === i.statut, 'historique différent du statut actuel');
  }
  return anomalies;
}

/** Nombre d'éléments par valeur, pour afficher la répartition. */
export function repartition(valeurs: string[]): Record<string, number> {
  const total: Record<string, number> = {};
  for (const v of valeurs) total[v] = (total[v] ?? 0) + 1;
  return total;
}
