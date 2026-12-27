import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.constants.js';
import {
  actionsPermises,
  type EtatIncident,
  type Modification,
  verifierModification,
} from './incident-regles.js';

const admin: SessionUser = { id: 1, role: 'ADMIN' };
const tech: SessionUser = { id: 2, role: 'TECHNICIAN' };
const autreTech: SessionUser = { id: 3, role: 'TECHNICIAN' };
const superviseur: SessionUser = { id: 4, role: 'SUPERVISOR' };

const ouvertNonAffecte: EtatIncident = { statut: 'OPEN', affecteAId: null };
const ouvertATech: EtatIncident = { statut: 'OPEN', affecteAId: tech.id };
const enCoursATech: EtatIncident = {
  statut: 'IN_PROGRESS',
  affecteAId: tech.id,
};
const resoluATech: EtatIncident = { statut: 'RESOLVED', affecteAId: tech.id };

const verifier = (u: SessionUser, i: EtatIncident, m: Modification) => () =>
  verifierModification(u, i, m);

describe('verifierModification · droits (403)', () => {
  it.each<[string, SessionUser, EtatIncident, Modification]>([
    [
      'un technicien sur l’incident d’un autre',
      autreTech,
      ouvertATech,
      { statut: 'IN_PROGRESS' },
    ],
    [
      'un technicien sur un incident non affecté',
      tech,
      ouvertNonAffecte,
      { statut: 'IN_PROGRESS' },
    ],
    [
      'un technicien qui s’affecte',
      tech,
      ouvertNonAffecte,
      { affecteAId: tech.id },
    ],
    [
      'un technicien qui change la priorité',
      tech,
      ouvertATech,
      { priorite: 'LOW' },
    ],
    [
      'un superviseur qui change le statut',
      superviseur,
      ouvertATech,
      { statut: 'IN_PROGRESS' },
    ],
    [
      'un superviseur qui affecte',
      superviseur,
      ouvertNonAffecte,
      { affecteAId: tech.id },
    ],
    [
      'un superviseur qui change la priorité',
      superviseur,
      ouvertATech,
      { priorite: 'HIGH' },
    ],
    [
      'un superviseur, même sur un incident résolu',
      superviseur,
      resoluATech,
      { priorite: 'HIGH' },
    ],
  ])('refuse %s', (_, user, incident, modif) => {
    expect(verifier(user, incident, modif)).toThrow(ForbiddenException);
  });

  it.each<[string, SessionUser, EtatIncident, Modification]>([
    [
      'le technicien affecté fait avancer le statut',
      tech,
      ouvertATech,
      { statut: 'IN_PROGRESS' },
    ],
    [
      'le technicien affecté résout',
      tech,
      enCoursATech,
      { statut: 'RESOLVED' },
    ],
    ['l’admin affecte', admin, ouvertNonAffecte, { affecteAId: tech.id }],
    [
      'l’admin réaffecte un incident en cours',
      admin,
      enCoursATech,
      { affecteAId: autreTech.id },
    ],
    [
      'l’admin change la priorité',
      admin,
      ouvertATech,
      { priorite: 'CRITICAL' },
    ],
    [
      'l’admin affecte et prend en charge en une fois',
      admin,
      ouvertNonAffecte,
      { affecteAId: tech.id, statut: 'IN_PROGRESS' },
    ],
  ])('accepte : %s', (_, user, incident, modif) => {
    expect(verifier(user, incident, modif)).not.toThrow();
  });
});

describe('verifierModification · cycle de vie (400)', () => {
  it.each<[string, EtatIncident, Modification, string]>([
    [
      'saut OPEN → RESOLVED',
      ouvertATech,
      { statut: 'RESOLVED' },
      'Transition OPEN → RESOLVED',
    ],
    [
      'retour IN_PROGRESS → OPEN',
      enCoursATech,
      { statut: 'OPEN' },
      'Transition IN_PROGRESS → OPEN',
    ],
    [
      'prise en charge sans affectation',
      ouvertNonAffecte,
      { statut: 'IN_PROGRESS' },
      'Affectez',
    ],
    [
      'désaffecter un incident en cours',
      enCoursATech,
      { affecteAId: null },
      'doit rester affecté',
    ],
    [
      'modifier un incident résolu',
      resoluATech,
      { priorite: 'LOW' },
      'Incident résolu',
    ],
    [
      'rouvrir un incident résolu',
      resoluATech,
      { statut: 'OPEN' },
      'Incident résolu',
    ],
  ])('refuse : %s', (_, incident, modif, message) => {
    const essai = verifier(admin, incident, modif);
    expect(essai).toThrow(BadRequestException);
    expect(essai).toThrow(message);
  });

  it('refuse aussi au technicien affecté de modifier son incident résolu', () => {
    expect(verifier(tech, resoluATech, { statut: 'RESOLVED' })).toThrow(
      BadRequestException,
    );
  });

  it('tolère une valeur identique (aucun changement)', () => {
    expect(verifier(admin, ouvertATech, { statut: 'OPEN' })).not.toThrow();
  });
});

describe('actionsPermises', () => {
  const aucune = {
    statutsSuivants: [],
    peutAffecter: false,
    peutChangerPriorite: false,
  };

  it('admin : tout, l’étape suivante seulement si l’incident est affecté', () => {
    expect(actionsPermises(admin, ouvertNonAffecte)).toEqual({
      statutsSuivants: [],
      peutAffecter: true,
      peutChangerPriorite: true,
    });
    expect(actionsPermises(admin, ouvertATech).statutsSuivants).toEqual([
      'IN_PROGRESS',
    ]);
  });

  it('technicien affecté : l’étape suivante uniquement', () => {
    expect(actionsPermises(tech, ouvertATech)).toEqual({
      ...aucune,
      statutsSuivants: ['IN_PROGRESS'],
    });
    expect(actionsPermises(tech, enCoursATech).statutsSuivants).toEqual([
      'RESOLVED',
    ]);
  });

  it.each<[string, SessionUser, EtatIncident]>([
    ['autre technicien', autreTech, ouvertATech],
    ['superviseur', superviseur, ouvertATech],
    ['admin sur un incident résolu', admin, resoluATech],
  ])('%s : aucune action', (_, user, incident) => {
    expect(actionsPermises(user, incident)).toEqual(aucune);
  });
});
