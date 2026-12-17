import { Transform } from 'class-transformer';
import {
  IsDefined,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import {
  PRIORITES,
  type Priorite,
} from '../../database/entities/incident.entity.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Corps de POST /api/incidents. Seuls ces champs sont lus : le statut (toujours OPEN),
 * le déclarant (utilisateur connecté) et l'affectation sont fixés par l'API, et tout
 * autre champ envoyé est ignoré (ValidationPipe `whitelist`).
 *
 * Ordre des règles : class-validator les vérifie DE BAS EN HAUT et, avec
 * `stopAtFirstError`, ne renvoie que la première en échec. On écrit donc la règle la
 * plus simple (champ présent) en bas, la plus précise (longueur, valeur) en haut.
 */
export class CreateIncidentDto {
  @MaxLength(200, { message: 'titre ne doit pas dépasser 200 caractères' })
  @IsString({ message: 'titre doit être une chaîne de caractères' })
  @IsNotEmpty({ message: 'titre est obligatoire' })
  @Transform(trim)
  titre: string;

  @IsString({ message: 'description doit être une chaîne de caractères' })
  @IsNotEmpty({ message: 'description est obligatoire' })
  @Transform(trim)
  description: string;

  @IsIn(PRIORITES, {
    message: `priorite doit valoir ${PRIORITES.join(', ')}`,
  })
  @IsDefined({ message: 'priorite est obligatoire' })
  priorite: Priorite;

  @Min(1, { message: 'serviceId doit être un entier positif' })
  @IsInt({ message: 'serviceId doit être un entier' })
  @IsDefined({ message: 'serviceId est obligatoire' })
  serviceId: number;
}
