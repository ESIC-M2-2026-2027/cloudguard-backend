import { Controller, Get } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Roles } from '../auth/roles.decorator.js';
import { Utilisateur } from '../database/entities/utilisateur.entity.js';

type Technicien = { id: number; nom: string; prenom: string };

@Controller('techniciens')
export class TechniciensController {
  constructor(
    @InjectRepository(Utilisateur)
    private readonly utilisateurs: Repository<Utilisateur>,
  ) {}

  /** Techniciens à qui un incident peut être affecté (menu d'affectation). Sans email. */
  @Get()
  @Roles('ADMIN')
  list(): Promise<Technicien[]> {
    return this.utilisateurs.find({
      select: { id: true, nom: true, prenom: true },
      where: { role: 'TECHNICIAN' },
      order: { prenom: 'ASC', nom: 'ASC' },
    });
  }
}
