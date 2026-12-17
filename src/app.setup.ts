import { type INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';

/** Configuration commune à main.ts et aux tests e2e. */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
  app.use(cookieParser()); // lit le cookie de session (voir src/auth)
  // Valide les corps et paramètres typés par une classe (DTO) : 400 si invalide.
  // whitelist : les champs non déclarés dans le DTO sont ignorés (ex. `statut` à la création).
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      stopAtFirstError: true, // un seul message par champ (le premier non respecté)
    }),
  );
  app.enableCors({
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
    credentials: true, // autorise le frontend à envoyer le cookie de session
  });
}
