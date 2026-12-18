import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  type EntityManager,
  FindOptionsWhere,
  Repository,
} from 'typeorm';
import type { SessionUser } from '../auth/auth.constants.js';
import { Historique } from '../database/entities/historique.entity.js';
import {
  Incident,
  type Priorite,
  type Statut,
} from '../database/entities/incident.entity.js';
import { Service } from '../database/entities/service.entity.js';
import { Utilisateur } from '../database/entities/utilisateur.entity.js';
import type { CreateIncidentDto } from './dto/create-incident.dto.js';
import type { ListIncidentsQuery } from './dto/list-incidents.query.js';
import type { UpdateIncidentDto } from './dto/update-incident.dto.js';
import {
  type ActionsPermises,
  actionsPermises,
  type EtatIncident,
  verifierModification,
} from './incident-regles.js';

type Personne = { id: number; nom: string; prenom: string };

/** Incident tel que renvoyé par l'API : jamais d'email ni de hash des utilisateurs. */
export type IncidentResponse = {
  id: number;
  titre: string;
  description: string;
  priorite: Priorite;
  statut: Statut;
  dateCreation: Date;
  dateResolution: Date | null;
  dateMiseAJour: Date;
  service: { id: number; nom: string };
  creePar: Personne;
  affecteA: Personne | null;
};

export type HistoriqueResponse = {
  id: number;
  action: string;
  ancienneValeur: string | null;
  nouvelleValeur: string | null;
  date: Date;
  changePar: Personne;
};

/** Fiche incident : l'incident, son historique et les actions permises à l'utilisateur connecté. */
export type IncidentDetailResponse = IncidentResponse & {
  historique: HistoriqueResponse[];
  actions: ActionsPermises;
};

const RELATIONS = { service: true, creePar: true, affecteA: true } as const;

@Injectable()
export class IncidentsService {
  constructor(
    @InjectRepository(Incident)
    private readonly incidents: Repository<Incident>,
    private readonly dataSource: DataSource,
  ) {}

  /** UC4 · Liste des incidents, plus récents d'abord, filtrée si demandé. */
  async list(filtres: ListIncidentsQuery): Promise<IncidentResponse[]> {
    const where: FindOptionsWhere<Incident> = {};
    if (filtres.statut) where.statut = filtres.statut;
    if (filtres.priorite) where.priorite = filtres.priorite;
    if (filtres.serviceId) where.service = { id: filtres.serviceId };

    const incidents = await this.incidents.find({
      where,
      relations: RELATIONS,
      order: { dateCreation: 'DESC', id: 'DESC' },
    });
    return incidents.map(toResponse);
  }

  /**
   * UC3 · Déclarer un incident. Statut forcé à OPEN (RG4), déclarant = utilisateur connecté,
   * sans affectation. Une ligne d'historique CREATION est écrite dans la même transaction (RG8).
   */
  async create(
    dto: CreateIncidentDto,
    utilisateurId: number,
  ): Promise<IncidentResponse> {
    const id = await this.dataSource.transaction(async (manager) => {
      const service = await manager.findOneBy(Service, { id: dto.serviceId });
      if (!service) {
        throw new BadRequestException(`Service ${dto.serviceId} inexistant`);
      }
      const declarant = { id: utilisateurId } as Utilisateur;

      const incident = await manager.save(
        manager.create(Incident, {
          titre: dto.titre,
          description: dto.description,
          priorite: dto.priorite,
          statut: 'OPEN',
          dateResolution: null,
          creePar: declarant,
          affecteA: null,
          service,
        }),
      );

      await manager.save(
        manager.create(Historique, {
          action: 'CREATION',
          ancienneValeur: null,
          nouvelleValeur: 'OPEN',
          incident,
          changePar: declarant,
        }),
      );
      return incident.id;
    });

    const cree = await this.incidents.findOneOrFail({
      where: { id },
      relations: RELATIONS,
    });
    return toResponse(cree);
  }

  /** UC5 · Fiche d'un incident, avec son historique (plus ancien d'abord). 404 si inconnu. */
  async get(id: number, user: SessionUser): Promise<IncidentDetailResponse> {
    const incident = await this.incidents.findOne({
      where: { id },
      relations: RELATIONS,
    });
    if (!incident) throw new NotFoundException(`Incident ${id} introuvable`);

    return {
      ...toResponse(incident),
      historique: await this.lireHistorique(id),
      actions: actionsPermises(user, etat(incident)),
    };
  }

  /** Historique d'un incident (plus ancien d'abord). 404 si l'incident est inconnu. */
  async history(id: number): Promise<HistoriqueResponse[]> {
    if (!(await this.incidents.existsBy({ id }))) {
      throw new NotFoundException(`Incident ${id} introuvable`);
    }
    return this.lireHistorique(id);
  }

  private async lireHistorique(id: number): Promise<HistoriqueResponse[]> {
    const lignes = await this.dataSource.getRepository(Historique).find({
      where: { incident: { id } },
      relations: { changePar: true },
      order: { date: 'ASC', id: 'ASC' },
    });
    return lignes.map((h) => ({
      id: h.id,
      action: h.action,
      ancienneValeur: h.ancienneValeur,
      nouvelleValeur: h.nouvelleValeur,
      date: h.date,
      changePar: personne(h.changePar),
    }));
  }

  /**
   * UC6, UC7, UC8 · Changer le statut, l'affectation ou la priorité, selon le rôle (TP2-01).
   * Une ligne d'historique par champ modifié, dans la même transaction (RG8). La ligne de
   * l'incident est verrouillée pour que deux modifications simultanées ne se croisent pas.
   */
  async update(
    id: number,
    dto: UpdateIncidentDto,
    user: SessionUser,
  ): Promise<IncidentDetailResponse> {
    if (
      dto.statut === undefined &&
      dto.priorite === undefined &&
      dto.assigned_to === undefined
    ) {
      throw new BadRequestException(
        'Aucune modification : envoyer statut, priorite ou assigned_to',
      );
    }

    await this.dataSource.transaction(async (manager) => {
      const verrou = await manager.findOne(Incident, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!verrou) throw new NotFoundException(`Incident ${id} introuvable`);
      const incident = await manager.findOneOrFail(Incident, {
        where: { id },
        relations: { affecteA: true },
      });

      verifierModification(user, etat(incident), {
        statut: dto.statut,
        priorite: dto.priorite,
        affecteAId: dto.assigned_to,
      });

      const lignes: Pick<
        Historique,
        'action' | 'ancienneValeur' | 'nouvelleValeur'
      >[] = [];

      if (
        dto.assigned_to !== undefined &&
        dto.assigned_to !== (incident.affecteA?.id ?? null)
      ) {
        const technicien =
          dto.assigned_to === null
            ? null
            : await trouverTechnicien(manager, dto.assigned_to);
        lignes.push({
          action: 'AFFECTATION',
          ancienneValeur: nomComplet(incident.affecteA),
          nouvelleValeur: nomComplet(technicien),
        });
        incident.affecteA = technicien;
      }
      if (dto.priorite !== undefined && dto.priorite !== incident.priorite) {
        lignes.push({
          action: 'CHANGEMENT_PRIORITE',
          ancienneValeur: incident.priorite,
          nouvelleValeur: dto.priorite,
        });
        incident.priorite = dto.priorite;
      }
      if (dto.statut !== undefined && dto.statut !== incident.statut) {
        lignes.push({
          action: 'CHANGEMENT_STATUT',
          ancienneValeur: incident.statut,
          nouvelleValeur: dto.statut,
        });
        incident.statut = dto.statut;
        // RG7 : date de résolution renseignée au passage à RESOLVED.
        if (dto.statut === 'RESOLVED') incident.dateResolution = new Date();
      }

      if (lignes.length === 0) return; // mêmes valeurs qu'avant : rien à enregistrer
      await manager.save(incident);
      const auteur = { id: user.id } as Utilisateur;
      await manager.save(
        lignes.map((ligne) =>
          manager.create(Historique, { ...ligne, incident, changePar: auteur }),
        ),
      );
    });

    return this.get(id, user);
  }
}

/** Seul un technicien peut recevoir un incident (400 sinon, l'id vient du client). */
async function trouverTechnicien(
  manager: EntityManager,
  id: number,
): Promise<Utilisateur> {
  const technicien = await manager.findOneBy(Utilisateur, { id });
  if (!technicien || technicien.role !== 'TECHNICIAN') {
    throw new BadRequestException(`Utilisateur ${id} : technicien inexistant`);
  }
  return technicien;
}

const nomComplet = (u: Utilisateur | null): string | null =>
  u ? `${u.prenom} ${u.nom}` : null;

const etat = (i: Incident): EtatIncident => ({
  statut: i.statut,
  affecteAId: i.affecteA?.id ?? null,
});

const personne = (u: Utilisateur): Personne => ({
  id: u.id,
  nom: u.nom,
  prenom: u.prenom,
});

function toResponse(i: Incident): IncidentResponse {
  return {
    id: i.id,
    titre: i.titre,
    description: i.description,
    priorite: i.priorite,
    statut: i.statut,
    dateCreation: i.dateCreation,
    dateResolution: i.dateResolution,
    dateMiseAJour: i.dateMiseAJour,
    service: { id: i.service.id, nom: i.service.nom },
    creePar: personne(i.creePar),
    affecteA: i.affecteA ? personne(i.affecteA) : null,
  };
}
