import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type { SessionUser } from '../auth/auth.constants.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Roles } from '../auth/roles.decorator.js';
import { CreateIncidentDto } from './dto/create-incident.dto.js';
import { ListIncidentsQuery } from './dto/list-incidents.query.js';
import { UpdateIncidentDto } from './dto/update-incident.dto.js';
import {
  type HistoriqueResponse,
  type IncidentDetailResponse,
  type IncidentResponse,
  IncidentsService,
} from './incidents.service.js';

/** Id d'incident dans l'URL : 400 si ce n'est pas un entier. */
const IdPipe = new ParseIntPipe({
  exceptionFactory: () => new BadRequestException('id doit être un entier'),
});

// Droits : docs/matrice-droits.md (TP2-01). 401 sans session (AuthGuard global). Lecture
// ouverte à tous les rôles ; création réservée à ADMIN et TECHNICIAN ; les droits de
// modification (PATCH), qui dépendent aussi de l'incident, sont dans incident-regles.ts.
@Controller('incidents')
export class IncidentsController {
  constructor(private readonly incidents: IncidentsService) {}

  /** GET /api/incidents?statut=&priorite=&serviceId= */
  @Get()
  list(@Query() filtres: ListIncidentsQuery): Promise<IncidentResponse[]> {
    return this.incidents.list(filtres);
  }

  /** POST /api/incidents → 201 avec l'incident créé (statut OPEN). SUPERVISOR : 403. */
  @Post()
  @Roles('ADMIN', 'TECHNICIAN')
  create(
    @Body() dto: CreateIncidentDto,
    @CurrentUser() user: SessionUser,
  ): Promise<IncidentResponse> {
    return this.incidents.create(dto, user.id);
  }

  /** GET /api/incidents/:id → fiche, historique et actions permises. 404 si inconnu. */
  @Get(':id')
  get(
    @Param('id', IdPipe) id: number,
    @CurrentUser() user: SessionUser,
  ): Promise<IncidentDetailResponse> {
    return this.incidents.get(id, user);
  }

  /** GET /api/incidents/:id/history → historique, plus ancien d'abord. 404 si inconnu. */
  @Get(':id/history')
  history(@Param('id', IdPipe) id: number): Promise<HistoriqueResponse[]> {
    return this.incidents.history(id);
  }

  /**
   * PATCH /api/incidents/:id { statut?, priorite?, assigned_to? } → fiche mise à jour.
   * 403 si le rôle ne le permet pas, 400 si la valeur ou la transition est refusée.
   */
  @Patch(':id')
  update(
    @Param('id', IdPipe) id: number,
    @Body() dto: UpdateIncidentDto,
    @CurrentUser() user: SessionUser,
  ): Promise<IncidentDetailResponse> {
    return this.incidents.update(id, dto, user);
  }
}
