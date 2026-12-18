import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Response } from 'express';
import { DEFAULT_EXPIRES_IN, SESSION_COOKIE } from './auth.constants.js';
import type { AuthenticatedRequest } from './auth.guard.js';
import { AuthService, type Profil } from './auth.service.js';
import { Public } from './public.decorator.js';

@Controller('auth')
export class AuthController {
  private readonly cookieOptions: CookieOptions;
  private readonly maxAgeMs: number;

  constructor(
    private readonly auth: AuthService,
    config: ConfigService,
  ) {
    this.maxAgeMs =
      Number(config.get('JWT_EXPIRES_IN', DEFAULT_EXPIRES_IN)) * 1000;
    this.cookieOptions = {
      httpOnly: true, // illisible par le JavaScript de la page (protège du vol par XSS)
      sameSite: 'lax', // pas envoyé par les requêtes POST d'un autre site (CSRF)
      secure: config.get<string>('COOKIE_SECURE', 'false') === 'true', // HTTPS seulement en prod
      path: '/',
    };
  }

  /** UC1 · Se connecter : pose le cookie de session et renvoie le profil. */
  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Profil> {
    const { email, password } = parseLogin(body);
    const { token, profil } = await this.auth.login(email, password);
    res.cookie(SESSION_COOKIE, token, {
      ...this.cookieOptions,
      maxAge: this.maxAgeMs,
    });
    return profil;
  }

  /** Supprime le cookie de session. Public : doit marcher même si la session a expiré. */
  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Res({ passthrough: true }) res: Response): void {
    res.clearCookie(SESSION_COOKIE, this.cookieOptions);
  }

  /** UC2 · Consulter son profil. */
  @Get('me')
  me(@Req() req: AuthenticatedRequest): Promise<Profil> {
    return this.auth.me(req.user.id);
  }
}

function parseLogin(body: unknown): { email: string; password: string } {
  const { email, password } = (body ?? {}) as Record<string, unknown>;
  if (
    typeof email !== 'string' ||
    email.trim() === '' ||
    typeof password !== 'string' ||
    password === ''
  ) {
    throw new BadRequestException('Email et mot de passe obligatoires');
  }
  return { email, password };
}
