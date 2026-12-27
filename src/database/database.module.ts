import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ENTITES } from './connexion.js';

// Déclare les 4 tables du MLD (docs/database/mcd-mld.md). Les modules métier importent
// ce module pour injecter les repositories.
@Module({
  imports: [TypeOrmModule.forFeature(ENTITES)],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
