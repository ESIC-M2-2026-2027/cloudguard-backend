import { IsIn, IsInt, IsOptional, Min } from 'class-validator';
import {
  PRIORITES,
  type Priorite,
  STATUTS,
  type Statut,
} from '../../database/entities/incident.entity.js';

/**
 * Corps de PATCH /api/incidents/:id. Tous les champs sont optionnels mais au moins un est
 * exigé (vérifié par le service). Les autres champs (titre, description…) sont ignorés.
 * `assigned_to: null` retire l'affectation. Règles vérifiées de bas en haut (voir CreateIncidentDto).
 * Noms des champs : ceux de la matrice des droits (docs/matrice-droits.md).
 */
export class UpdateIncidentDto {
  @IsIn(STATUTS, { message: `statut doit valoir ${STATUTS.join(', ')}` })
  @IsOptional()
  statut?: Statut;

  @IsIn(PRIORITES, { message: `priorite doit valoir ${PRIORITES.join(', ')}` })
  @IsOptional()
  priorite?: Priorite;

  // IsOptional laisse passer null (désaffecter) et l'absence du champ (pas de changement).
  @Min(1, { message: 'assigned_to doit être un entier positif ou null' })
  @IsInt({ message: 'assigned_to doit être un entier ou null' })
  @IsOptional()
  assigned_to?: number | null;
}
