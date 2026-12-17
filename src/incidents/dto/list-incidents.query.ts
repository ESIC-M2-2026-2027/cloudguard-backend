import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Min } from 'class-validator';
import {
  PRIORITES,
  type Priorite,
  STATUTS,
  type Statut,
} from '../../database/entities/incident.entity.js';

/** Filtres de GET /api/incidents, tous optionnels et combinables. */
export class ListIncidentsQuery {
  @IsOptional()
  @IsIn(STATUTS, { message: `statut doit valoir ${STATUTS.join(', ')}` })
  statut?: Statut;

  @IsOptional()
  @IsIn(PRIORITES, { message: `priorite doit valoir ${PRIORITES.join(', ')}` })
  priorite?: Priorite;

  // Règles vérifiées de bas en haut (voir CreateIncidentDto).
  @Min(1, { message: 'serviceId doit être un entier positif' })
  @IsInt({ message: 'serviceId doit être un entier' })
  @IsOptional()
  @Type(() => Number) // les paramètres d'URL arrivent en texte
  serviceId?: number;
}
