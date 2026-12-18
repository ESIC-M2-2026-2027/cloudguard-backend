import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.constants.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { CreateIncidentDto } from './dto/create-incident.dto.js';
import { ListIncidentsQuery } from './dto/list-incidents.query.js';
import {
  type IncidentResponse,
  IncidentsService,
} from './incidents.service.js';

// Routes protégées par l'AuthGuard global : 401 sans session. Accessibles à tous les rôles.
@Controller('incidents')
export class IncidentsController {
  constructor(private readonly incidents: IncidentsService) {}

  /** GET /api/incidents?statut=&priorite=&serviceId= */
  @Get()
  list(@Query() filtres: ListIncidentsQuery): Promise<IncidentResponse[]> {
    return this.incidents.list(filtres);
  }

  /** POST /api/incidents → 201 avec l'incident créé (statut OPEN). */
  @Post()
  create(
    @Body() dto: CreateIncidentDto,
    @CurrentUser() user: SessionUser,
  ): Promise<IncidentResponse> {
    return this.incidents.create(dto, user.id);
  }
}
