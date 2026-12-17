import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { SESSION_COOKIE } from './auth.constants.js';
import { AuthGuard } from './auth.guard.js';

describe('AuthGuard', () => {
  const secret = 'y'.repeat(32);
  const jwt = new JwtService({ secret });
  let isPublic: boolean;
  let guard: AuthGuard;

  const contexte = (cookies: Record<string, string> = {}) => {
    const request: Record<string, unknown> = { cookies };
    const context = {
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return { context, request };
  };

  beforeEach(() => {
    isPublic = false;
    const reflector = {
      getAllAndOverride: () => isPublic,
    } as unknown as Reflector;
    guard = new AuthGuard(jwt, reflector);
  });

  it('laisse passer une route @Public() sans cookie', async () => {
    isPublic = true;
    await expect(guard.canActivate(contexte().context)).resolves.toBe(true);
  });

  it('refuse (401) une requête sans cookie', async () => {
    await expect(guard.canActivate(contexte().context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('refuse un jeton signé avec une autre clé', async () => {
    const token = await new JwtService({ secret: 'z'.repeat(32) }).signAsync({
      sub: 1,
      role: 'ADMIN',
    });
    const { context } = contexte({ [SESSION_COOKIE]: token });
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('refuse un jeton expiré', async () => {
    const token = await jwt.signAsync(
      { sub: 1, role: 'ADMIN' },
      { expiresIn: -10 },
    );
    const { context } = contexte({ [SESSION_COOKIE]: token });
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('accepte un jeton valide et place l’utilisateur sur la requête', async () => {
    const token = await jwt.signAsync({ sub: 3, role: 'SUPERVISOR' });
    const { context, request } = contexte({ [SESSION_COOKIE]: token });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user).toEqual({ id: 3, role: 'SUPERVISOR' });
  });
});
