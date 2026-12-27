import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '../auth/public.decorator.js';
import { HealthService, HealthStatus } from './health.service.js';

// Public : utilisé par le frontend et la supervision sans être connecté.
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  /** Disponibilité de l'API : 200 si tout va bien, 503 si une dépendance est indisponible. */
  @Get()
  async health(): Promise<HealthStatus> {
    const result = await this.healthService.check();
    if (result.status !== 'ok') {
      throw new ServiceUnavailableException(result);
    }
    return result;
  }
}
