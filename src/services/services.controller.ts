import { Controller, Get } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Service } from '../database/entities/service.entity.js';

@Controller('services')
export class ServicesController {
  constructor(
    @InjectRepository(Service) private readonly services: Repository<Service>,
  ) {}

  /** Liste des services surveillés, triée par nom (pour le formulaire de déclaration). */
  @Get()
  list(): Promise<Service[]> {
    return this.services.find({ order: { nom: 'ASC' } });
  }
}
