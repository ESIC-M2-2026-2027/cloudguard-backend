import { type Priorite, type Statut } from './entities/incident.entity.js';

// Jeu de données de DÉMONSTRATION (TP3) : 40 incidents 100 % synthétiques. Aucune personne,
// entreprise, adresse ou panne réelle. Les services et les comptes viennent de seed-data.ts.

/** Comptes du seed (seed-data.ts) utilisés par la démo. */
export const EMAILS = {
  admin: 'admin@cloudguard.test',
  thomas: 'technicien@cloudguard.test',
  lea: 'technicien2@cloudguard.test',
} as const;
export type Acteur = keyof typeof EMAILS;
export type Technicien = Exclude<Acteur, 'admin'>;

/**
 * Toutes les durées sont en heures. Le statut n'est pas saisi : il est déduit des étapes
 * renseignées, ce qui évite les incohérences (résolu sans prise en charge, par exemple).
 */
export type IncidentDemo = {
  /** Référence stable, écrite dans la description : évite les doublons. Ne pas la réutiliser. */
  ref: string;
  titre: string;
  description: string;
  service: string;
  priorite: Priorite;
  /** Priorité à la déclaration, si un administrateur l'a changée ensuite. */
  prioriteInitiale?: Priorite;
  declarant: Acteur;
  /** Déclaré il y a N heures (par rapport au chargement). */
  ilYa: number;
  technicien?: Technicien;
  /** Pris en charge N heures après la déclaration → IN_PROGRESS. */
  prisEnChargeApres?: number;
  /** Résolu N heures après la déclaration → RESOLVED. */
  resoluApres?: number;
};

const COMMANDES = 'API Commandes';
const RESERVATION = 'Portail Réservation';
const LIVRAISON = 'Suivi Livraison';
const AUTH = 'Authentification';
const PAIEMENT = 'Passerelle Paiement';

// Du plus ancien au plus récent.
// prettier-ignore
export const INCIDENTS_DEMO: IncidentDemo[] = [
  // --- Résolus (22) ---
  { ref: 'DEMO-01', titre: 'Paiements refusés en masse', description: 'La passerelle renvoie des erreurs 502 pour toutes les cartes.', service: PAIEMENT, priorite: 'CRITICAL', declarant: 'admin', ilYa: 1060, technicien: 'thomas', prisEnChargeApres: 0.5, resoluApres: 3 },
  { ref: 'DEMO-02', titre: 'Export CSV des commandes incomplet', description: 'Les commandes de la dernière heure manquent dans le fichier exporté.', service: COMMANDES, priorite: 'LOW', declarant: 'lea', ilYa: 1010, technicien: 'lea', prisEnChargeApres: 24, resoluApres: 96 },
  { ref: 'DEMO-03', titre: 'Positions des colis figées', description: 'La carte de suivi ne se met plus à jour depuis le matin.', service: LIVRAISON, priorite: 'HIGH', declarant: 'thomas', ilYa: 960, technicien: 'thomas', prisEnChargeApres: 1, resoluApres: 9 },
  { ref: 'DEMO-04', titre: 'Lenteur de la page de recherche', description: 'La recherche de créneaux met plus de 8 secondes à répondre.', service: RESERVATION, priorite: 'MEDIUM', declarant: 'lea', ilYa: 900, technicien: 'lea', prisEnChargeApres: 6, resoluApres: 38 },
  { ref: 'DEMO-05', titre: 'Connexion impossible pour tous les utilisateurs', description: 'Le service de sessions ne répond plus après un redémarrage.', service: AUTH, priorite: 'CRITICAL', prioriteInitiale: 'HIGH', declarant: 'thomas', ilYa: 850, technicien: 'lea', prisEnChargeApres: 0.4, resoluApres: 2 },
  { ref: 'DEMO-06', titre: 'Doublons dans la liste des commandes', description: 'Certaines commandes apparaissent deux fois après un rafraîchissement.', service: COMMANDES, priorite: 'MEDIUM', declarant: 'admin', ilYa: 800, technicien: 'thomas', prisEnChargeApres: 5, resoluApres: 30 },
  { ref: 'DEMO-07', titre: 'Remboursements en attente', description: 'Les remboursements restent bloqués au statut « en cours ».', service: PAIEMENT, priorite: 'HIGH', declarant: 'lea', ilYa: 755, technicien: 'lea', prisEnChargeApres: 2, resoluApres: 14 },
  { ref: 'DEMO-08', titre: 'Libellé de statut mal traduit', description: 'Le statut « Delivered » s’affiche en anglais.', service: LIVRAISON, priorite: 'LOW', declarant: 'thomas', ilYa: 710, technicien: 'thomas', prisEnChargeApres: 30, resoluApres: 80 },
  { ref: 'DEMO-09', titre: 'Création de commande en erreur 500', description: 'Erreur systématique lorsque le panier dépasse 50 articles.', service: COMMANDES, priorite: 'HIGH', prioriteInitiale: 'MEDIUM', declarant: 'thomas', ilYa: 660, technicien: 'thomas', prisEnChargeApres: 1.5, resoluApres: 11 },
  { ref: 'DEMO-10', titre: 'Rapprochement bancaire décalé', description: 'Un écart de quelques centimes apparaît dans le rapport quotidien.', service: PAIEMENT, priorite: 'MEDIUM', declarant: 'admin', ilYa: 610, technicien: 'lea', prisEnChargeApres: 8, resoluApres: 46 },
  { ref: 'DEMO-11', titre: 'Base des commandes saturée', description: 'Plus aucune connexion disponible : les boutiques sont à l’arrêt.', service: COMMANDES, priorite: 'CRITICAL', declarant: 'admin', ilYa: 560, technicien: 'thomas', prisEnChargeApres: 0.3, resoluApres: 5 },
  { ref: 'DEMO-12', titre: 'Notifications de livraison en retard', description: 'Les messages partent avec environ une heure de décalage.', service: LIVRAISON, priorite: 'MEDIUM', declarant: 'lea', ilYa: 515, technicien: 'lea', prisEnChargeApres: 4, resoluApres: 27 },
  { ref: 'DEMO-13', titre: 'Calendrier illisible sur mobile', description: 'Les jours se chevauchent sur les petits écrans.', service: RESERVATION, priorite: 'LOW', declarant: 'lea', ilYa: 470, technicien: 'thomas', prisEnChargeApres: 26, resoluApres: 110 },
  { ref: 'DEMO-14', titre: 'Déconnexions intempestives', description: 'Les sessions expirent après quelques minutes au lieu d’une heure.', service: AUTH, priorite: 'HIGH', declarant: 'thomas', ilYa: 430, technicien: 'thomas', prisEnChargeApres: 2, resoluApres: 16 },
  { ref: 'DEMO-15', titre: 'Double débit sur certains paiements', description: 'Une nouvelle tentative automatique débite deux fois le montant.', service: PAIEMENT, priorite: 'CRITICAL', prioriteInitiale: 'HIGH', declarant: 'lea', ilYa: 385, technicien: 'lea', prisEnChargeApres: 0.6, resoluApres: 6 },
  { ref: 'DEMO-16', titre: 'Filtre par date inopérant', description: 'Le filtre renvoie toutes les commandes, quelle que soit la période.', service: COMMANDES, priorite: 'MEDIUM', declarant: 'thomas', ilYa: 340, technicien: 'lea', prisEnChargeApres: 7, resoluApres: 42 },
  { ref: 'DEMO-17', titre: 'Adresse de livraison tronquée', description: 'Les adresses de plus de 60 caractères sont coupées sur l’étiquette.', service: LIVRAISON, priorite: 'MEDIUM', declarant: 'admin', ilYa: 300, technicien: 'thomas', prisEnChargeApres: 5, resoluApres: 35 },
  { ref: 'DEMO-18', titre: 'Logo absent des reçus', description: 'Le logo ne s’affiche plus dans les reçus de paiement.', service: PAIEMENT, priorite: 'LOW', declarant: 'thomas', ilYa: 265, technicien: 'lea', prisEnChargeApres: 20, resoluApres: 74 },
  { ref: 'DEMO-19', titre: 'Webhooks de paiement perdus', description: 'Environ 5 % des confirmations de paiement ne sont pas reçues.', service: PAIEMENT, priorite: 'HIGH', declarant: 'admin', ilYa: 220, technicien: 'thomas', prisEnChargeApres: 1, resoluApres: 12 },
  { ref: 'DEMO-20', titre: 'Annulation de réservation refusée', description: 'Le bouton d’annulation renvoie une erreur de validation.', service: RESERVATION, priorite: 'MEDIUM', declarant: 'lea', ilYa: 180, technicien: 'lea', prisEnChargeApres: 6, resoluApres: 33 },
  { ref: 'DEMO-21', titre: 'Pic de latence sur l’API', description: 'Le temps de réponse dépasse 5 secondes aux heures de pointe.', service: COMMANDES, priorite: 'HIGH', declarant: 'thomas', ilYa: 130, technicien: 'thomas', prisEnChargeApres: 1.5, resoluApres: 8 },
  { ref: 'DEMO-22', titre: 'Message d’erreur peu clair à la connexion', description: 'Le message ne précise pas quoi faire après plusieurs échecs.', service: AUTH, priorite: 'LOW', declarant: 'admin', ilYa: 125, technicien: 'thomas', prisEnChargeApres: 18, resoluApres: 88 },
  // --- En cours (8) ---
  { ref: 'DEMO-23', titre: 'Horaires d’ouverture incorrects', description: 'Les jours fériés sont affichés comme des jours ouverts.', service: RESERVATION, priorite: 'LOW', declarant: 'thomas', ilYa: 120, technicien: 'thomas', prisEnChargeApres: 30 },
  { ref: 'DEMO-24', titre: 'Statut de colis incohérent', description: 'Des colis livrés repassent au statut « en transit ».', service: LIVRAISON, priorite: 'MEDIUM', declarant: 'lea', ilYa: 96, technicien: 'lea', prisEnChargeApres: 8 },
  { ref: 'DEMO-25', titre: 'Total de commande mal arrondi', description: 'Un centime d’écart entre le panier et la confirmation.', service: COMMANDES, priorite: 'MEDIUM', declarant: 'admin', ilYa: 72, technicien: 'thomas', prisEnChargeApres: 10 },
  { ref: 'DEMO-26', titre: 'Paiement en plusieurs fois indisponible', description: 'L’option n’est plus proposée au moment de payer.', service: PAIEMENT, priorite: 'HIGH', prioriteInitiale: 'LOW', declarant: 'lea', ilYa: 52, technicien: 'lea', prisEnChargeApres: 3 },
  { ref: 'DEMO-27', titre: 'Réinitialisation du mot de passe en échec', description: 'Le lien reçu est déjà indiqué comme expiré.', service: AUTH, priorite: 'HIGH', declarant: 'thomas', ilYa: 30, technicien: 'thomas', prisEnChargeApres: 2 },
  { ref: 'DEMO-28', titre: 'Commandes bloquées avant expédition', description: 'Les commandes payées ne sont plus transmises à la livraison.', service: COMMANDES, priorite: 'CRITICAL', prioriteInitiale: 'HIGH', declarant: 'admin', ilYa: 20, technicien: 'lea', prisEnChargeApres: 1 },
  { ref: 'DEMO-29', titre: 'Scans de colis non enregistrés', description: 'Les scans du dépôt fictif « Nord » n’arrivent plus.', service: LIVRAISON, priorite: 'HIGH', declarant: 'thomas', ilYa: 14, technicien: 'thomas', prisEnChargeApres: 1.5 },
  { ref: 'DEMO-30', titre: 'Délais anormaux chez un prestataire de paiement', description: 'Une transaction sur trois dépasse le délai autorisé.', service: PAIEMENT, priorite: 'CRITICAL', declarant: 'lea', ilYa: 6, technicien: 'thomas', prisEnChargeApres: 0.5 },
  // --- Ouverts (10) : 4 affectés, 6 à affecter ---
  { ref: 'DEMO-31', titre: 'Aide en ligne obsolète', description: 'Les captures d’écran montrent l’ancienne interface.', service: RESERVATION, priorite: 'LOW', declarant: 'lea', ilYa: 150 },
  { ref: 'DEMO-32', titre: 'Tri des commandes non conservé', description: 'Le tri choisi est perdu au changement de page.', service: COMMANDES, priorite: 'LOW', declarant: 'thomas', ilYa: 100, technicien: 'lea' },
  { ref: 'DEMO-33', titre: 'Fuseau horaire erroné sur le suivi', description: 'Les heures de passage sont décalées d’une heure.', service: LIVRAISON, priorite: 'MEDIUM', declarant: 'lea', ilYa: 60 },
  { ref: 'DEMO-34', titre: 'Reçus envoyés en double', description: 'Deux messages identiques sont envoyés pour un même paiement.', service: PAIEMENT, priorite: 'MEDIUM', declarant: 'admin', ilYa: 44, technicien: 'thomas' },
  { ref: 'DEMO-35', titre: 'Alerte sur les tentatives de connexion', description: 'Hausse inhabituelle des échecs de connexion sur des comptes de test.', service: AUTH, priorite: 'HIGH', declarant: 'admin', ilYa: 26, technicien: 'lea' },
  { ref: 'DEMO-36', titre: 'Code promotionnel ignoré', description: 'La remise n’est pas appliquée au total de la commande.', service: COMMANDES, priorite: 'MEDIUM', declarant: 'thomas', ilYa: 18 },
  { ref: 'DEMO-37', titre: 'Preuve de livraison introuvable', description: 'La signature ne s’affiche plus sur la fiche du colis.', service: LIVRAISON, priorite: 'MEDIUM', declarant: 'lea', ilYa: 10, technicien: 'thomas' },
  { ref: 'DEMO-38', titre: 'Certificat de test bientôt expiré', description: 'Le certificat de pay.cloudguard.example expire dans 7 jours.', service: PAIEMENT, priorite: 'HIGH', declarant: 'admin', ilYa: 5 },
  { ref: 'DEMO-39', titre: 'Erreurs intermittentes à la création de commande', description: 'Environ une requête sur vingt échoue sans message clair.', service: COMMANDES, priorite: 'HIGH', declarant: 'thomas', ilYa: 3 },
  { ref: 'DEMO-40', titre: 'Passerelle de paiement injoignable', description: 'Aucune transaction n’aboutit depuis quelques minutes.', service: PAIEMENT, priorite: 'CRITICAL', declarant: 'lea', ilYa: 1 },
];

/** Une étape de la vie d'un incident : devient une ligne de la table historique (RG8). */
export type Etape = {
  action:
    'CREATION' | 'CHANGEMENT_PRIORITE' | 'AFFECTATION' | 'CHANGEMENT_STATUT';
  /** Heures écoulées depuis la déclaration. */
  apres: number;
  auteur: Acteur;
  ancienne: string | null;
  /** AFFECTATION : clé du technicien, remplacée par son nom complet au chargement. */
  nouvelle: string;
};

export function statutDe(i: IncidentDemo): Statut {
  if (i.resoluApres !== undefined) return 'RESOLVED';
  return i.prisEnChargeApres !== undefined ? 'IN_PROGRESS' : 'OPEN';
}

/**
 * Étapes d'un incident, dans l'ordre, comme si elles avaient été faites dans l'application :
 * l'administrateur change la priorité et affecte, le technicien affecté change le statut.
 */
export function etapesDe(i: IncidentDemo): Etape[] {
  const etapes: Etape[] = [
    {
      action: 'CREATION',
      apres: 0,
      auteur: i.declarant,
      ancienne: null,
      nouvelle: 'OPEN',
    },
  ];
  // L'affectation précède la prise en charge ; le changement de priorité précède l'affectation.
  const affecteApres = (i.prisEnChargeApres ?? Math.min(2, i.ilYa)) / 2;
  if (i.prioriteInitiale) {
    etapes.push({
      action: 'CHANGEMENT_PRIORITE',
      apres: affecteApres / 2,
      auteur: 'admin',
      ancienne: i.prioriteInitiale,
      nouvelle: i.priorite,
    });
  }
  if (!i.technicien) return etapes;
  etapes.push({
    action: 'AFFECTATION',
    apres: affecteApres,
    auteur: 'admin',
    ancienne: null,
    nouvelle: i.technicien,
  });
  if (i.prisEnChargeApres !== undefined) {
    etapes.push({
      action: 'CHANGEMENT_STATUT',
      apres: i.prisEnChargeApres,
      auteur: i.technicien,
      ancienne: 'OPEN',
      nouvelle: 'IN_PROGRESS',
    });
  }
  if (i.resoluApres !== undefined) {
    etapes.push({
      action: 'CHANGEMENT_STATUT',
      apres: i.resoluApres,
      auteur: i.technicien,
      ancienne: 'IN_PROGRESS',
      nouvelle: 'RESOLVED',
    });
  }
  return etapes;
}
