import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { TechniciensController } from './techniciens.controller.js';

@Module({
  imports: [DatabaseModule],
  controllers: [TechniciensController],
})
export class UtilisateursModule {}
