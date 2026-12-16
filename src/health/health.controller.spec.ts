import { ServiceUnavailableException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';

describe('HealthController', () => {
  let controller: HealthController;
  const query = vi.fn();

  beforeEach(async () => {
    query.mockReset();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [HealthService, { provide: DataSource, useValue: { query } }],
    }).compile();

    controller = module.get(HealthController);
  });

  it('renvoie le statut et la version quand la base répond', async () => {
    query.mockResolvedValue([]);

    const result = await controller.health();

    expect(result).toMatchObject({ status: 'ok', database: 'up' });
    expect(result.version).toMatch(/^\d+\.\d+\.\d+/);
    expect(typeof result.uptime).toBe('number');
    expect(Number.isNaN(Date.parse(result.timestamp))).toBe(false);
  });

  it('renvoie 503 quand la base est indisponible', async () => {
    query.mockRejectedValue(new Error('connection refused'));

    await expect(controller.health()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
