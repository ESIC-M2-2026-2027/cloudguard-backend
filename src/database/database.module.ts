import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Historique } from './entities/historique.entity.js';
import { Incident } from './entities/incident.entity.js';
import { Service } from './entities/service.entity.js';
import { Utilisateur } from './entities/utilisateur.entity.js';

// Déclare les 4 tables du MLD (docs/database/mcd-mld.md). Les modules métier importent
// ce module pour injecter les repositories.
@Module({
  imports: [
    TypeOrmModule.forFeature([Utilisateur, Service, Incident, Historique]),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
