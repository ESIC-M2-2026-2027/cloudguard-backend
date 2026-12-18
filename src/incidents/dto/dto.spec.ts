import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateIncidentDto } from './create-incident.dto.js';
import { ListIncidentsQuery } from './list-incidents.query.js';
import { UpdateIncidentDto } from './update-incident.dto.js';

const erreurs = async <T extends object>(cls: new () => T, plain: object) => {
  const result = await validate(plainToInstance(cls, plain), {
    whitelist: true,
  });
  return result.map((e) => e.property);
};

describe('CreateIncidentDto', () => {
  const valide = {
    titre: 'API Commandes en erreur 500',
    description: 'Les commandes échouent depuis 10 h.',
    priorite: 'HIGH',
    serviceId: 1,
  };

  it('accepte un incident valide', async () => {
    expect(await erreurs(CreateIncidentDto, valide)).toEqual([]);
  });

  it.each(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])(
    'accepte la priorité %s',
    async (priorite) => {
      expect(await erreurs(CreateIncidentDto, { ...valide, priorite })).toEqual(
        [],
      );
    },
  );

  it.each([
    ['priorité inconnue', { priorite: 'URGENT' }, 'priorite'],
    ['priorité en minuscules', { priorite: 'high' }, 'priorite'],
    ['titre vide', { titre: '   ' }, 'titre'],
    ['titre trop long', { titre: 'x'.repeat(201) }, 'titre'],
    ['description manquante', { description: undefined }, 'description'],
    ['serviceId texte', { serviceId: 'abc' }, 'serviceId'],
    ['serviceId négatif', { serviceId: -1 }, 'serviceId'],
  ])('refuse : %s', async (_, champ, propriete) => {
    expect(await erreurs(CreateIncidentDto, { ...valide, ...champ })).toContain(
      propriete,
    );
  });

  it('enlève les espaces autour du titre', () => {
    const dto = plainToInstance(CreateIncidentDto, {
      ...valide,
      titre: '  Panne  ',
    });
    expect(dto.titre).toBe('Panne');
  });
});

describe('ListIncidentsQuery', () => {
  it('accepte aucun filtre', async () => {
    expect(await erreurs(ListIncidentsQuery, {})).toEqual([]);
  });

  it('accepte les filtres valides et convertit serviceId en nombre', async () => {
    const query = plainToInstance(ListIncidentsQuery, {
      statut: 'OPEN',
      priorite: 'CRITICAL',
      serviceId: '3',
    });
    expect(await validate(query)).toEqual([]);
    expect(query.serviceId).toBe(3);
  });

  it.each([
    [{ statut: 'CLOSED' }, 'statut'],
    [{ priorite: 'URGENT' }, 'priorite'],
    [{ serviceId: 'abc' }, 'serviceId'],
  ])('refuse le filtre %o', async (filtre, propriete) => {
    expect(await erreurs(ListIncidentsQuery, filtre)).toContain(propriete);
  });
});

describe('UpdateIncidentDto', () => {
  it.each([
    [{}],
    [{ statut: 'IN_PROGRESS' }],
    [{ priorite: 'CRITICAL' }],
    [{ assigned_to: 2 }],
    [{ assigned_to: null }],
  ])('accepte %o', async (corps) => {
    expect(await erreurs(UpdateIncidentDto, corps)).toEqual([]);
  });

  it.each([
    [{ statut: 'CLOSED' }, 'statut'],
    [{ priorite: 'URGENT' }, 'priorite'],
    [{ assigned_to: 'abc' }, 'assigned_to'],
    [{ assigned_to: 0 }, 'assigned_to'],
  ])('refuse %o', async (corps, propriete) => {
    expect(await erreurs(UpdateIncidentDto, corps)).toContain(propriete);
  });
});
