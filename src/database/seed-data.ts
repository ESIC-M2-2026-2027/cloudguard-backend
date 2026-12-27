import type { Role } from './entities/utilisateur.entity.js';

// Données 100 % synthétiques : aucune personne, entreprise ou adresse réelle.
// Le domaine `.test` est réservé aux tests (RFC 2606) et ne peut pas recevoir d'email.

export const SERVICES: { nom: string; description: string }[] = [
  {
    nom: 'API Commandes',
    description: 'Création et suivi des commandes des boutiques en ligne',
  },
  {
    nom: 'Portail Réservation',
    description: 'Site de réservation utilisé par les clients finaux',
  },
  {
    nom: 'Suivi Livraison',
    description: 'Position et statut des colis en cours de livraison',
  },
  {
    nom: 'Authentification',
    description: 'Connexion des utilisateurs et gestion des sessions',
  },
  {
    nom: 'Passerelle Paiement',
    description: 'Échanges avec les prestataires de paiement',
  },
  {
    nom: 'Catalogue Produits',
    description: 'Fiches produits, prix et stocks affichés aux clients',
  },
  {
    nom: 'Notifications',
    description: 'Envoi des emails et SMS de suivi aux clients',
  },
  {
    nom: 'Espace Client',
    description: 'Compte client, factures et historique des achats',
  },
];

// Un compte de test par rôle, plus un 2e technicien (TP2-02 : un technicien ne peut pas
// modifier l'incident d'un autre). Le mot de passe vient de SEED_PASSWORD (.env).
export const COMPTES: {
  nom: string;
  prenom: string;
  email: string;
  role: Role;
}[] = [
  {
    nom: 'Admin',
    prenom: 'Alice',
    email: 'admin@cloudguard.test',
    role: 'ADMIN',
  },
  {
    nom: 'Technicien',
    prenom: 'Thomas',
    email: 'technicien@cloudguard.test',
    role: 'TECHNICIAN',
  },
  {
    nom: 'Technicienne',
    prenom: 'Léa',
    email: 'technicien2@cloudguard.test',
    role: 'TECHNICIAN',
  },
  {
    nom: 'Superviseur',
    prenom: 'Sarah',
    email: 'superviseur@cloudguard.test',
    role: 'SUPERVISOR',
  },
  // Comptes supplémentaires (TP2-05) : les incidents sont répartis entre plusieurs personnes.
  {
    nom: 'Exemple',
    prenom: 'Nadia',
    email: 'nadia.exemple@cloudguard.test',
    role: 'ADMIN',
  },
  {
    nom: 'Modèle',
    prenom: 'Karim',
    email: 'karim.modele@cloudguard.test',
    role: 'TECHNICIAN',
  },
  {
    nom: 'Fictive',
    prenom: 'Julie',
    email: 'julie.fictive@cloudguard.test',
    role: 'TECHNICIAN',
  },
  {
    nom: 'Démo',
    prenom: 'Hugo',
    email: 'hugo.demo@cloudguard.test',
    role: 'TECHNICIAN',
  },
  {
    nom: 'Essai',
    prenom: 'Inès',
    email: 'ines.essai@cloudguard.test',
    role: 'TECHNICIAN',
  },
  {
    nom: 'Témoin',
    prenom: 'Marc',
    email: 'marc.temoin@cloudguard.test',
    role: 'SUPERVISOR',
  },
];
