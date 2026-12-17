import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, FindOptionsWhere, Repository } from 'typeorm';
import { Historique } from '../database/entities/historique.entity.js';
import {
  Incident,
  type Priorite,
  type Statut,
} from '../database/entities/incident.entity.js';
import { Service } from '../database/entities/service.entity.js';
import type { Utilisateur } from '../database/entities/utilisateur.entity.js';
import type { CreateIncidentDto } from './dto/create-incident.dto.js';
import type { ListIncidentsQuery } from './dto/list-incidents.query.js';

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
}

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
