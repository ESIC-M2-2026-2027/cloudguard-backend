import { NestFactory } from '@nestjs/core';
import bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module.js';
import { Service } from './entities/service.entity.js';
import { Utilisateur } from './entities/utilisateur.entity.js';
import { COMPTES, SERVICES } from './seed-data.js';

// Insère les données fictives. Relançable sans doublon : les services (par nom) et les
// comptes (par email) déjà présents sont remis à leur valeur de départ, mot de passe compris.
async function seed() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Seed interdit en production : comptes de test.');
  }
  const motDePasse = process.env.SEED_PASSWORD;
  if (!motDePasse) {
    throw new Error('Définir SEED_PASSWORD dans .env avant de lancer le seed.');
  }

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const comptes = await Promise.all(
      COMPTES.map(async (compte) => ({
        ...compte,
        motDePasse: await bcrypt.hash(motDePasse, 12),
      })),
    );
    await app.get(DataSource).transaction(async (manager) => {
      await manager.upsert(Service, SERVICES, ['nom']);
      await manager.upsert(Utilisateur, comptes, ['email']);
    });
    console.log(
      `Seed terminé : ${SERVICES.length} services, ${COMPTES.length} comptes.`,
    );
  } finally {
    await app.close();
  }
}

await seed();
