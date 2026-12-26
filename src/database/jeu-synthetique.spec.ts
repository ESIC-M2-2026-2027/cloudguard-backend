import { controlerQualite, repartition } from './controle-qualite.js';
import {
  DATE_REFERENCE,
  GRAINE,
  genererIncidents,
  type IncidentJeu,
  NB_INCIDENTS,
} from './jeu-synthetique.js';
import { COMPTES, SERVICES } from './seed-data.js';

const controler = (incidents: IncidentJeu[]) =>
  controlerQualite(
    { services: SERVICES, comptes: COMPTES, incidents },
    DATE_REFERENCE,
  );

describe('Jeu de données synthétiques', () => {
  const incidents = genererIncidents();

  it('est reproductible : même graine, mêmes données', () => {
    expect(genererIncidents(GRAINE)).toEqual(incidents);
    expect(genererIncidents(GRAINE + 1)).not.toEqual(incidents);
  });

  it('passe le contrôle qualité, quelle que soit la graine', () => {
    expect(incidents).toHaveLength(NB_INCIDENTS);
    expect(controler(incidents)).toEqual([]);
    for (let graine = 0; graine < 50; graine++) {
      expect(controler(genererIncidents(graine))).toEqual([]);
    }
  });

  it('ne répète aucun titre', () => {
    expect(new Set(incidents.map((i) => i.titre)).size).toBe(NB_INCIDENTS);
  });

  it('a une répartition crédible des priorités et des statuts', () => {
    const p = repartition(incidents.map((i) => i.priorite));
    expect(p.MEDIUM).toBeGreaterThan(p.HIGH);
    expect(p.HIGH).toBeGreaterThan(p.CRITICAL);
    expect(p.LOW).toBeGreaterThan(p.CRITICAL);
    expect(p.CRITICAL).toBeGreaterThan(0);

    const s = repartition(incidents.map((i) => i.statut));
    expect(s.RESOLVED / NB_INCIDENTS).toBeGreaterThan(0.6);
    expect(s.RESOLVED / NB_INCIDENTS).toBeLessThan(0.95);
    expect(s.OPEN).toBeGreaterThanOrEqual(5);
    expect(s.IN_PROGRESS).toBeGreaterThanOrEqual(5);
  });

  it('contient un incident critique non résolu (indicateur TP2-04)', () => {
    expect(
      incidents.some(
        (i) => i.priorite === 'CRITICAL' && i.statut !== 'RESOLVED',
      ),
    ).toBe(true);
  });

  it('couvre tous les services', () => {
    expect(new Set(incidents.map((i) => i.service)).size).toBe(SERVICES.length);
  });

  it('refuse un nombre trop grand pour rester sans doublon', () => {
    expect(() => genererIncidents(GRAINE, 121)).toThrow('Au plus 120');
  });
});

describe('controlerQualite', () => {
  const resolu = genererIncidents().find((i) => i.statut === 'RESOLVED')!;
  const avant = new Date(resolu.dateCreation.getTime() - 1000);
  const apres = new Date(DATE_REFERENCE.getTime() + 1);
  const superviseur = COMPTES.find((c) => c.role === 'SUPERVISOR')!.email;

  it.each<[string, Partial<IncidentJeu>, string]>([
    ['résolution avant création', { dateResolution: avant }, 'résolu avant'],
    ['RESOLVED sans date', { dateResolution: null }, 'date de résolution'],
    ['date future', { dateMiseAJour: apres }, 'futur'],
    ['priorité inconnue', { priorite: 'URGENT' as never }, 'priorité inconnue'],
    ['statut inconnu', { statut: 'CLOSED' as never }, 'statut inconnu'],
    ['service inconnu', { service: 'Autre' }, 'service inconnu'],
    ['technicien absent', { affecteA: null }, 'sans technicien'],
    ['affecté à un superviseur', { affecteA: superviseur }, 'non technicien'],
    ['déclaré par un superviseur', { creePar: superviseur }, 'déclarant'],
    ['historique vide', { historique: [] }, 'historique sans création'],
  ])('détecte : %s', (_, defaut, message) => {
    expect(controler([{ ...resolu, ...defaut }]).join('\n')).toContain(message);
  });

  it('détecte un incident en double', () => {
    expect(controler([resolu, { ...resolu }])).toEqual([
      expect.stringContaining('incident en double'),
    ]);
  });
});
