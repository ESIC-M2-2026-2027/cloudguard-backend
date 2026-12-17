import type { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';

/** Configuration commune à main.ts et aux tests e2e. */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
  app.use(cookieParser()); // lit le cookie de session (voir src/auth)
  app.enableCors({
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
    credentials: true, // autorise le frontend à envoyer le cookie de session
  });
}
