import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';

export type HealthStatus = {
  status: 'ok' | 'error';
  version: string;
  uptime: number;
  timestamp: string;
  database: 'up' | 'down';
};

/** Lit la version dans le package.json (présent à la racine en dev, en test et dans l'image Docker). */
function readVersion(): string {
  try {
    const pkg = JSON.parse(
      readFileSync(join(process.cwd(), 'package.json'), 'utf8'),
    ) as {
      version?: string;
    };
    return pkg.version ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);
  private readonly version = process.env.APP_VERSION ?? readVersion();

  constructor(private readonly dataSource: DataSource) {}

  async check(): Promise<HealthStatus> {
    const database = await this.pingDatabase();
    return {
      status: database === 'up' ? 'ok' : 'error',
      version: this.version,
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      database,
    };
  }

  private async pingDatabase(): Promise<'up' | 'down'> {
    try {
      await this.dataSource.query('SELECT 1');
      return 'up';
    } catch (error) {
      this.logger.warn(
        `Base de données injoignable : ${(error as Error).message}`,
      );
      return 'down';
    }
  }
}
