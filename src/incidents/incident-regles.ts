import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.constants.js';
import { MESSAGE_INTERDIT } from '../auth/roles.guard.js';
import type { Priorite, Statut } from '../database/entities/incident.entity.js';

// Matrice des droits (TP2-01) et cycle de vie d'un incident (RG6, RG7) : toutes les règles
// de modification sont ici, en fonctions pures, pour être testées sans base de données.
//
// | Modification          | ADMIN | TECHNICIAN                  | SUPERVISOR |
// |-----------------------|:-----:|:---------------------------:|:----------:|
// | Affecter / désaffecter|  oui  | non                         | non        |
// | Changer la priorité   |  oui  | non                         | non        |
// | Changer le statut     |  oui  | oui, s'il lui est affecté   | non        |

/** Étape suivante du cycle OPEN → IN_PROGRESS → RESOLVED ; null quand l'incident est clos. */
export const STATUT_SUIVANT: Record<Statut, Statut | null> = {
  OPEN: 'IN_PROGRESS',
  IN_PROGRESS: 'RESOLVED',
  RESOLVED: null,
};

/** Ce qu'il faut savoir d'un incident pour décider des droits. */
export type EtatIncident = { statut: Statut; affecteAId: number | null };

/** Corps de PATCH : un champ absent (undefined) n'est pas modifié ; affecteAId null = désaffecter. */
export type Modification = {
  statut?: Statut;
  priorite?: Priorite;
  affecteAId?: number | null;
};

/** Actions proposées à l'utilisateur connecté sur la fiche (le frontend affiche ces boutons). */
export type ActionsPermises = {
  statutsSuivants: Statut[];
  peutAffecter: boolean;
  peutChangerPriorite: boolean;
};

const estAdmin = (user: SessionUser) => user.role === 'ADMIN';

/** Le technicien ne traite que SES incidents (ceux qui lui sont affectés). */
const traiteIncident = (user: SessionUser, incident: EtatIncident) =>
  estAdmin(user) ||
  (user.role === 'TECHNICIAN' && incident.affecteAId === user.id);

export function actionsPermises(
  user: SessionUser,
  incident: EtatIncident,
): ActionsPermises {
  if (incident.statut === 'RESOLVED') {
    return {
      statutsSuivants: [],
      peutAffecter: false,
      peutChangerPriorite: false,
    };
  }
  const suivant = STATUT_SUIVANT[incident.statut];
  // Un incident ne peut être pris en charge que s'il est affecté à quelqu'un.
  const statutPossible =
    suivant !== null &&
    traiteIncident(user, incident) &&
    incident.affecteAId !== null;

  return {
    statutsSuivants: statutPossible ? [suivant] : [],
    peutAffecter: estAdmin(user),
    peutChangerPriorite: estAdmin(user),
  };
}

/**
 * Vérifie une modification avant de l'appliquer.
 * - 403 si le rôle ne permet pas l'un des champs demandés (contrôlé en premier) ;
 * - 400 si la modification ne respecte pas le cycle de vie.
 * Les valeurs identiques à l'existant sont tolérées (aucun changement).
 */
export function verifierModification(
  user: SessionUser,
  incident: EtatIncident,
  modif: Modification,
): void {
  const changeStatut =
    modif.statut !== undefined && modif.statut !== incident.statut;
  const changeAffectation =
    modif.affecteAId !== undefined && modif.affecteAId !== incident.affecteAId;

  // 1. Droits : selon le rôle, avant de regarder les valeurs.
  if (
    (modif.affecteAId !== undefined && !estAdmin(user)) ||
    (modif.priorite !== undefined && !estAdmin(user)) ||
    (modif.statut !== undefined && !traiteIncident(user, incident))
  ) {
    throw new ForbiddenException(MESSAGE_INTERDIT);
  }

  // 2. Cycle de vie.
  if (incident.statut === 'RESOLVED') {
    throw new BadRequestException(
      'Incident résolu : il ne peut plus être modifié',
    );
  }

  if (changeStatut) {
    const attendu = STATUT_SUIVANT[incident.statut];
    if (modif.statut !== attendu) {
      throw new BadRequestException(
        `Transition ${incident.statut} → ${modif.statut} non autorisée (étape suivante : ${attendu})`,
      );
    }
  }

  const affecteApres = changeAffectation
    ? modif.affecteAId
    : incident.affecteAId;
  const statutApres = changeStatut ? modif.statut : incident.statut;
  if (statutApres !== 'OPEN' && affecteApres === null) {
    throw new BadRequestException(
      changeStatut
        ? 'Affectez l’incident à un technicien avant de le prendre en charge'
        : 'Un incident en cours doit rester affecté à un technicien',
    );
  }
}
