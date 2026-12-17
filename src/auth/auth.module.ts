import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { DatabaseModule } from '../database/database.module.js';
import { DEFAULT_EXPIRES_IN, MIN_SECRET_LENGTH } from './auth.constants.js';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';

@Module({
  imports: [
    DatabaseModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        // Le secret vient UNIQUEMENT de l'environnement : pas de valeur par défaut.
        const secret = config.getOrThrow<string>('JWT_SECRET');
        if (secret.length < MIN_SECRET_LENGTH) {
          throw new Error(
            `JWT_SECRET doit contenir au moins ${MIN_SECRET_LENGTH} caractères.`,
          );
        }
        return {
          secret,
          signOptions: {
            algorithm: 'HS256',
            expiresIn: Number(
              config.get('JWT_EXPIRES_IN', DEFAULT_EXPIRES_IN),
            ),
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    // Toutes les routes sont protégées par défaut ; @Public() pour les exceptions.
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AuthModule {}
