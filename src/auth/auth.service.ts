import { randomUUID } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import {
  type Role,
  Utilisateur,
} from '../database/entities/utilisateur.entity.js';
import type { JwtPayload } from './auth.constants.js';

export type Profil = {
  id: number;
  nom: string;
  prenom: string;
  email: string;
  role: Role;
};

// Hash bcrypt (même coût que le seed) d'un mot de passe aléatoire, calculé au démarrage.
// Il sert à faire la même comparaison quand l'email est inconnu : le temps de réponse ne
// révèle pas si le compte existe.
const HASH_FACTICE = bcrypt.hashSync(randomUUID(), 12);

const IDENTIFIANTS_INVALIDES = 'Email ou mot de passe incorrect';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(Utilisateur)
    private readonly utilisateurs: Repository<Utilisateur>,
    private readonly jwt: JwtService,
  ) {}

  /** Vérifie les identifiants et renvoie le profil et un jeton signé. */
  async login(
    email: string,
    motDePasse: string,
  ): Promise<{ token: string; profil: Profil }> {
    const utilisateur = await this.utilisateurs
      .createQueryBuilder('u')
      .addSelect('u.motDePasse') // colonne en select: false
      .where('LOWER(u.email) = LOWER(:email)', { email: email.trim() })
      .getOne();

    const valide = await bcrypt.compare(
      motDePasse,
      utilisateur?.motDePasse ?? HASH_FACTICE,
    );
    if (!utilisateur || !valide) {
      // Message identique dans les deux cas (UC1) : on ne dit pas lequel est faux.
      throw new UnauthorizedException(IDENTIFIANTS_INVALIDES);
    }

    const payload: JwtPayload = { sub: utilisateur.id, role: utilisateur.role };
    const token = await this.jwt.signAsync(payload);
    return { token, profil: toProfil(utilisateur) };
  }

  /** Profil de l'utilisateur connecté, relu en base (rôle à jour, compte toujours existant). */
  async me(id: number): Promise<Profil> {
    const utilisateur = await this.utilisateurs.findOneBy({ id });
    if (!utilisateur) {
      throw new UnauthorizedException('Session invalide ou expirée');
    }
    return toProfil(utilisateur);
  }
}

function toProfil(u: Utilisateur): Profil {
  return {
    id: u.id,
    nom: u.nom,
    prenom: u.prenom,
    email: u.email,
    role: u.role,
  };
}
