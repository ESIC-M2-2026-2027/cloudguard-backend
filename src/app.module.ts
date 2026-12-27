import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { HealthModule } from './health/health.module.js';
import { optionsConnexion } from './database/connexion.js';
import { DatabaseModule } from './database/database.module.js';
import { AuthModule } from './auth/auth.module.js';
import { IncidentsModule } from './incidents/incidents.module.js';
import { ServicesModule } from './services/services.module.js';
import { StatsModule } from './stats/stats.module.js';
import { UtilisateursModule } from './utilisateurs/utilisateurs.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        ...optionsConnexion(config),
        autoLoadEntities: true,
        // Pratique en dev : crée/maj les tables depuis les entités.
        // Toujours false en prod : le schéma vient des migrations (npm run migration:run).
        synchronize: config.get<string>('DB_SYNCHRONIZE', 'false') === 'true',
      }),
    }),
    HealthModule,
    DatabaseModule,
    AuthModule,
    ServicesModule,
    IncidentsModule,
    UtilisateursModule,
    StatsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
