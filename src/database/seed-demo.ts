import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module.js';
import { chargerDemo } from './seed-demo-chargement.js';
import { INCIDENTS_DEMO } from './seed-demo-data.js';

// Ajoute les incidents de démonstration (TP3), après `npm run seed`. Relançable sans doublon.
async function seedDemo() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Seed interdit en production : données de démonstration.');
  }

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const ajoutes = await app
      .get(DataSource)
      .transaction((manager) => chargerDemo(manager));
    console.log(
      `Démo : ${ajoutes} incidents ajoutés, ${INCIDENTS_DEMO.length - ajoutes} déjà présents.`,
    );
  } finally {
    await app.close();
  }
}

await seedDemo();
