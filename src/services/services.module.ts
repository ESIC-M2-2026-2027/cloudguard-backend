import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { ServicesController } from './services.controller.js';

@Module({
  imports: [DatabaseModule],
  controllers: [ServicesController],
})
export class ServicesModule {}
