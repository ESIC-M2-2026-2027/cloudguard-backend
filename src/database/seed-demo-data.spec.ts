import type { SessionUser } from '../auth/auth.constants.js';
import {
  type EtatIncident,
  verifierModification,
} from '../incidents/incident-regles.js';
import type { Priorite, Statut } from './entities/incident.entity.js';
import { COMPTES, SERVICES } from './seed-data.js';
import {
  type Acteur,
  EMAILS,
  etapesDe,
  INCIDENTS_DEMO,
  statutDe,
} from './seed-demo-data.js';

const IDS: Record<Acteur, number> = { admin: 1, thomas: 2, lea: 3 };
const session = (acteur: Acteur): SessionUser => ({
  id: IDS[acteur],
  role: COMPTES.find((c) => c.email === EMAILS[acteur])!.role,
});
const compter = (cles: string[]) =>
  cles.reduce<Record<string, number>>(
    (total, cle) => ({ ...total, [cle]: (total[cle] ?? 0) + 1 }),
    {},
  );

describe('Données de démonstration', () => {
  it('a des références et des titres uniques', () => {
    expect(new Set(INCIDENTS_DEMO.map((i) => i.ref)).size).toBe(40);
    expect(new Set(INCIDENTS_DEMO.map((i) => i.titre)).size).toBe(40);
  });

  // Chiffres annoncés dans le README : à mettre à jour ensemble.
  it('a la répartition documentée', () => {
    expect(compter(INCIDENTS_DEMO.map(statutDe))).toEqual({
      OPEN: 10,
      IN_PROGRESS: 8,
      RESOLVED: 22,
    });
    expect(compter(INCIDENTS_DEMO.map((i) => i.priorite))).toEqual({
      CRITICAL: 7,
      HIGH: 12,
      MEDIUM: 13,
      LOW: 8,
    });
    expect(
      INCIDENTS_DEMO.filter(
        (i) => i.priorite === 'CRITICAL' && statutDe(i) !== 'RESOLVED',
      ),
    ).toHaveLength(3);
  });

  it.each(INCIDENTS_DEMO)('$ref respecte les règles métier', (demo) => {
    expect(SERVICES.map((s) => s.nom)).toContain(demo.service);

    const etapes = etapesDe(demo);
    const dates = etapes.map((e) => e.apres);
    expect(dates).toEqual([...dates].sort((a, b) => a - b));
    expect(dates.at(-1)).toBeLessThanOrEqual(demo.ilYa); // rien dans le futur

    // Rejoue chaque étape avec les règles de l'API : elle doit être autorisée.
    const etat: EtatIncident = { statut: 'OPEN', affecteAId: null };
    for (const { action, auteur, nouvelle } of etapes.slice(1)) {
      const modif =
        action === 'AFFECTATION'
          ? { affecteAId: IDS[nouvelle as Acteur] }
          : action === 'CHANGEMENT_STATUT'
            ? { statut: nouvelle as Statut }
            : { priorite: nouvelle as Priorite };
      expect(() =>
        verifierModification(session(auteur), etat, modif),
      ).not.toThrow();
      Object.assign(etat, modif);
    }
    expect(etat.statut).toBe(statutDe(demo));
  });
});
