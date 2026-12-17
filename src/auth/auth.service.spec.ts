import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import type { Repository } from 'typeorm';
import type { Utilisateur } from '../database/entities/utilisateur.entity.js';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  const jwt = new JwtService({ secret: 'x'.repeat(32) });
  const motDePasse = 'mot-de-passe-de-test';
  let hash: string;
  let trouve: Utilisateur | null;
  let service: AuthService;

  const utilisateur = (): Utilisateur => ({
    id: 7,
    nom: 'Test',
    prenom: 'Tess',
    email: 'tess@cloudguard.test',
    role: 'TECHNICIAN',
    motDePasse: hash,
  });

  beforeAll(async () => {
    hash = await bcrypt.hash(motDePasse, 4);
  });

  beforeEach(() => {
    trouve = null;
    const queryBuilder = {
      addSelect: () => queryBuilder,
      where: () => queryBuilder,
      getOne: () => Promise.resolve(trouve),
    };
    const repo = {
      createQueryBuilder: () => queryBuilder,
      findOneBy: () => Promise.resolve(trouve),
    } as unknown as Repository<Utilisateur>;
    service = new AuthService(repo, jwt);
  });

  it('renvoie un jeton signé et le profil sans le hash', async () => {
    trouve = utilisateur();

    const { token, profil } = await service.login(trouve.email, motDePasse);

    expect(profil).toEqual({
      id: 7,
      nom: 'Test',
      prenom: 'Tess',
      email: 'tess@cloudguard.test',
      role: 'TECHNICIAN',
    });
    expect(profil).not.toHaveProperty('motDePasse');
    await expect(jwt.verifyAsync(token)).resolves.toMatchObject({
      sub: 7,
      role: 'TECHNICIAN',
    });
  });

  it('refuse un mauvais mot de passe avec un message générique', async () => {
    trouve = utilisateur();
    const erreur = await service.login(trouve.email, 'faux').catch((e) => e);
    expect(erreur).toBeInstanceOf(UnauthorizedException);
    expect(erreur.message).toBe('Email ou mot de passe incorrect');
  });

  it('refuse un email inconnu avec le même message', async () => {
    const erreur = await service
      .login('inconnu@cloudguard.test', motDePasse)
      .catch((e) => e);
    expect(erreur).toBeInstanceOf(UnauthorizedException);
    expect(erreur.message).toBe('Email ou mot de passe incorrect');
  });

  it('me : refuse si le compte n’existe plus', async () => {
    await expect(service.me(7)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
