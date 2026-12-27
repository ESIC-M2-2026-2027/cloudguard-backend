import { Controller, Get } from '@nestjs/common';
import { Roles } from '../auth/roles.decorator.js';
import { type StatsResponse, StatsService } from './stats.service.js';

// Droits : docs/matrice-droits.md (TP2-01), ligne « Consulter les indicateurs ».
// 401 sans session (AuthGuard global) ; 403 pour un TECHNICIAN (RolesGuard).
@Controller('stats')
export class StatsController {
  constructor(private readonly stats: StatsService) {}

  /** GET /api/stats → indicateurs du tableau de bord, calculés depuis la base (TP2-04). */
  @Get()
  @Roles('ADMIN', 'SUPERVISOR')
  get(): Promise<StatsResponse> {
    return this.stats.calculer();
  }
}
