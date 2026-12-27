import type { Priorite, Statut } from './entities/incident.entity.js';
import type { Role } from './entities/utilisateur.entity.js';
import { COMPTES, SERVICES } from './seed-data.js';

// Jeu d'incidents synthétiques (TP2-05). Même graine + même date de référence = mêmes
// incidents, au caractère près : ni Math.random() ni date du jour dans ce fichier.

export const GRAINE = 2026;
export const NB_INCIDENTS = 120;
/** « Aujourd'hui » du jeu de données : aucun événement n'a lieu après cette date. */
export const DATE_REFERENCE = new Date('2026-12-18T08:00:00Z');
export const NB_JOURS = 90;

export type CompteJeu = {
  nom: string;
  prenom: string;
  email: string;
  role: Role;
};

export type EvenementJeu = {
  action:
    'CREATION' | 'AFFECTATION' | 'CHANGEMENT_PRIORITE' | 'CHANGEMENT_STATUT';
  ancienneValeur: string | null;
  nouvelleValeur: string | null;
  date: Date;
  /** Email de l'auteur. */
  auteur: string;
};

/** Incident décrit sans identifiant de base : services par nom, utilisateurs par email. */
export type IncidentJeu = {
  titre: string;
  description: string;
  priorite: Priorite;
  statut: Statut;
  dateCreation: Date;
  dateResolution: Date | null;
  dateMiseAJour: Date;
  service: string;
  creePar: string;
  affecteA: string | null;
  historique: EvenementJeu[];
};

type Gravite = 'forte' | 'moyenne' | 'faible';

// Symptômes par service. `poids` : part des incidents, un service exposé en a davantage.
const SYMPTOMES: Record<
  string,
  { poids: number; symptomes: [string, Gravite][] }
> = {
  'API Commandes': {
    poids: 5,
    symptomes: [
      ['Erreurs 500 à la validation du panier', 'forte'],
      ['Temps de réponse supérieur à 5 secondes', 'moyenne'],
      ['Commandes enregistrées en double', 'forte'],
      ['Statut de commande non actualisé', 'moyenne'],
      ['Export des commandes incomplet', 'faible'],
    ],
  },
  'Portail Réservation': {
    poids: 3,
    symptomes: [
      ['Page de réservation inaccessible', 'forte'],
      ['Créneaux disponibles non affichés', 'moyenne'],
      ['Annulation de réservation impossible', 'moyenne'],
      ['Calendrier décalé d’une heure', 'moyenne'],
      ['Faute d’affichage sur la page d’accueil', 'faible'],
    ],
  },
  'Suivi Livraison': {
    poids: 3,
    symptomes: [
      ['Position des colis figée', 'moyenne'],
      ['Colis livrés toujours affichés en transit', 'moyenne'],
      ['Carte de suivi vide', 'moyenne'],
      ['Flux transporteur interrompu', 'forte'],
      ['Libellé de statut incorrect', 'faible'],
    ],
  },
  Authentification: {
    poids: 3,
    symptomes: [
      ['Connexion impossible pour tous les utilisateurs', 'forte'],
      ['Déconnexions intempestives', 'moyenne'],
      ['Lien de réinitialisation expiré trop tôt', 'moyenne'],
      ['Pic de tentatives de connexion refusées', 'forte'],
      ['Message d’erreur peu clair à la connexion', 'faible'],
    ],
  },
  'Passerelle Paiement': {
    poids: 4,
    symptomes: [
      ['Paiements refusés à tort', 'forte'],
      ['Erreurs 502 du prestataire de paiement', 'forte'],
      ['Remboursements en attente', 'moyenne'],
      ['Confirmation de paiement tardive', 'moyenne'],
      ['Reçu de paiement mal formaté', 'faible'],
    ],
  },
  'Catalogue Produits': {
    poids: 2,
    symptomes: [
      ['Stocks affichés erronés', 'moyenne'],
      ['Recherche de produits sans résultat', 'moyenne'],
      ['Prix non mis à jour', 'forte'],
      ['Images de produits manquantes', 'faible'],
      ['Filtres du catalogue inactifs', 'faible'],
    ],
  },
  Notifications: {
    poids: 2,
    symptomes: [
      ['Emails de confirmation non envoyés', 'moyenne'],
      ['SMS envoyés en double', 'moyenne'],
      ['File d’envoi saturée', 'forte'],
      ['Emails envoyés avec plusieurs heures de retard', 'moyenne'],
      ['Mise en page des emails dégradée', 'faible'],
    ],
  },
  'Espace Client': {
    poids: 2,
    symptomes: [
      ['Factures impossibles à télécharger', 'moyenne'],
      ['Historique des achats vide', 'moyenne'],
      ['Modification du profil non enregistrée', 'moyenne'],
      ['Page du compte en erreur', 'forte'],
      ['Traductions manquantes', 'faible'],
    ],
  },
};

const CONTEXTES = [
  'depuis l’application mobile',
  'depuis un navigateur web',
  'en région Nord',
  'en région Sud',
  'aux heures de pointe',
  'après une mise à jour',
];

const SOURCES = [
  'Signalé par le support client',
  'Détecté par la supervision',
  'Constaté lors d’un contrôle quotidien',
  'Remonté par un partenaire',
];

const IMPACTS: Record<Priorite, string> = {
  LOW: 'Gêne mineure, sans blocage',
  MEDIUM: 'Une partie des utilisateurs est gênée, un contournement existe',
  HIGH: 'Fonction importante dégradée, sans contournement simple',
  CRITICAL: 'Service indisponible ou perte d’activité immédiate',
};

const PRIORITES_PAR_GRAVITE: Record<Gravite, [Priorite, number][]> = {
  forte: [
    ['CRITICAL', 20],
    ['HIGH', 60],
    ['MEDIUM', 20],
  ],
  moyenne: [
    ['HIGH', 20],
    ['MEDIUM', 60],
    ['LOW', 20],
  ],
  faible: [
    ['MEDIUM', 20],
    ['LOW', 80],
  ],
};

const HEURE = 3_600_000;
const JOUR = 24 * HEURE;

// Délais médians en heures : plus c'est urgent, plus c'est rapide.
const DELAIS: Record<
  Priorite,
  { affectation: number; priseEnCharge: number; resolution: number }
> = {
  CRITICAL: { affectation: 0.25, priseEnCharge: 0.25, resolution: 4 },
  HIGH: { affectation: 1, priseEnCharge: 2, resolution: 14 },
  MEDIUM: { affectation: 5, priseEnCharge: 12, resolution: 50 },
  LOW: { affectation: 16, priseEnCharge: 40, resolution: 110 },
};

/** Générateur pseudo-aléatoire mulberry32 : une graine donne toujours la même suite [0, 1[. */
function creerHasard(graine: number) {
  let etat = graine >>> 0;
  const reel = () => {
    etat = (etat + 0x6d2b79f5) >>> 0;
    let t = etat;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
  const choix = <T>(valeurs: readonly T[]): T =>
    valeurs[Math.floor(reel() * valeurs.length)];
  const pondere = <T>(valeurs: readonly (readonly [T, number])[]): T => {
    let reste = reel() * valeurs.reduce((total, [, poids]) => total + poids, 0);
    for (const [valeur, poids] of valeurs) {
      reste -= poids;
      if (reste < 0) return valeur;
    }
    return valeurs[valeurs.length - 1][0];
  };
  return { reel, choix, pondere, chance: (p: number) => reel() < p };
}

type Hasard = ReturnType<typeof creerHasard>;

/** Durée en ms autour d'une médiane en heures, avec quelques valeurs longues (0,25 à 3,25 fois). */
const duree = (h: Hasard, mediane: number) =>
  Math.ceil((mediane * (0.25 + 3 * h.reel() ** 2) * HEURE) / 60_000) * 60_000;

/** Date de création : surtout en semaine et en journée, quelques nuits et week-ends. */
function tirerCreation(h: Hasard, reference: Date): Date {
  for (;;) {
    const jour = new Date(
      reference.getTime() - Math.floor(h.reel() * NB_JOURS) * JOUR,
    );
    const weekend = [0, 6].includes(jour.getUTCDay());
    if (weekend && !h.chance(0.3)) continue;
    const heure = h.chance(0.85)
      ? 7 + Math.floor(h.reel() * 11)
      : Math.floor(h.reel() * 24);
    jour.setUTCHours(heure, Math.floor(h.reel() * 60), 0, 0);
    if (jour < reference) return jour;
  }
}

/**
 * Déroule la vie d'un incident selon les règles de l'API (incident-regles.ts) : affectation
 * par un ADMIN, puis IN_PROGRESS et RESOLVED par le technicien affecté. On s'arrête au premier
 * événement postérieur à la date de référence : le statut final découle donc des dates.
 */
function genererIncident(
  h: Hasard,
  reference: Date,
  dateCreation: Date,
  titresUtilises: Set<string>,
): Omit<IncidentJeu, 'description'> & { source: string } {
  const admins = COMPTES.filter((c) => c.role === 'ADMIN');
  const techniciens = COMPTES.filter((c) => c.role === 'TECHNICIAN');
  const nomComplet = (c: CompteJeu) => `${c.prenom} ${c.nom}`;

  let service: string;
  let titre: string;
  let gravite: Gravite;
  do {
    service = h.pondere(
      SERVICES.map((s) => [s.nom, SYMPTOMES[s.nom].poids] as const),
    );
    const [symptome, g] = h.choix(SYMPTOMES[service].symptomes);
    gravite = g;
    titre = `${symptome} ${h.choix(CONTEXTES)}`;
  } while (titresUtilises.has(titre));
  titresUtilises.add(titre);

  const createur = h.choix(h.chance(0.3) ? admins : techniciens);
  // État courant de l'incident, modifié par chaque événement.
  const etat: {
    priorite: Priorite;
    statut: Statut;
    affecte: CompteJeu | null;
    date: Date;
  } = {
    priorite: h.pondere(PRIORITES_PAR_GRAVITE[gravite]),
    statut: 'OPEN',
    affecte: null,
    date: dateCreation,
  };
  const historique: EvenementJeu[] = [
    {
      action: 'CREATION',
      ancienneValeur: null,
      nouvelleValeur: 'OPEN',
      date: dateCreation,
      auteur: createur.email,
    },
  ];

  /** Ajoute un événement ; false s'il tombe après la date de référence. */
  const ajouter = (
    delai: number,
    evenement: Omit<EvenementJeu, 'date'>,
  ): boolean => {
    const date = new Date(etat.date.getTime() + delai);
    if (date > reference) return false;
    etat.date = date;
    historique.push({ ...evenement, date });
    return true;
  };

  const changerPriorite = (delai: number): boolean => {
    const nouvelle = h.choix(
      (['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const).filter(
        (p) => p !== etat.priorite,
      ),
    );
    const fait = ajouter(delai, {
      action: 'CHANGEMENT_PRIORITE',
      ancienneValeur: etat.priorite,
      nouvelleValeur: nouvelle,
      auteur: h.choix(admins).email,
    });
    if (fait) etat.priorite = nouvelle;
    return fait;
  };

  const affecter = (delai: number): CompteJeu | null => {
    const ancien = etat.affecte;
    const nouveau = h.choix(
      techniciens.filter((t) => t.email !== ancien?.email),
    );
    const fait = ajouter(delai, {
      action: 'AFFECTATION',
      ancienneValeur: ancien && nomComplet(ancien),
      nouvelleValeur: nomComplet(nouveau),
      auteur: h.choix(admins).email,
    });
    if (!fait) return null;
    etat.affecte = nouveau;
    return nouveau;
  };

  const changerStatut = (
    delai: number,
    nouveau: Statut,
    technicien: CompteJeu,
  ): boolean => {
    const fait = ajouter(delai, {
      action: 'CHANGEMENT_STATUT',
      ancienneValeur: etat.statut,
      nouvelleValeur: nouveau,
      auteur: technicien.email,
    });
    if (fait) etat.statut = nouveau;
    return fait;
  };

  const derouler = () => {
    // Quelques incidents restent bloqués à une étape, comme dans un vrai stock.
    const blocage = h.pondere([
      ['aucun', 86],
      ['affectation', 4],
      ['priseEnCharge', 4],
      ['resolution', 6],
    ] as const);

    if (h.chance(0.12) && !changerPriorite(duree(h, 0.5))) return;
    const delais = DELAIS[etat.priorite];

    if (blocage === 'affectation') return;
    let technicien = affecter(duree(h, delais.affectation));
    if (technicien && h.chance(0.08)) {
      technicien = affecter(duree(h, delais.affectation));
    }
    if (!technicien || blocage === 'priseEnCharge') return;

    const pris = changerStatut(
      duree(h, delais.priseEnCharge),
      'IN_PROGRESS',
      technicien,
    );
    if (!pris || blocage === 'resolution') return;
    changerStatut(duree(h, delais.resolution), 'RESOLVED', technicien);
  };
  derouler();

  return {
    titre,
    source: h.choix(SOURCES),
    priorite: etat.priorite,
    statut: etat.statut,
    dateCreation,
    dateResolution: etat.statut === 'RESOLVED' ? etat.date : null,
    dateMiseAJour: etat.date,
    service,
    creePar: createur.email,
    affecteA: etat.affecte?.email ?? null,
    historique,
  };
}

/** Repère de fin de description : identifie les incidents du jeu, pour relancer le seed. */
export const REPERE_SQL = '\\[SYN-[0-9]{4}\\]$';

export function genererIncidents(
  graine = GRAINE,
  nombre = NB_INCIDENTS,
  reference = DATE_REFERENCE,
): IncidentJeu[] {
  // 8 services × 5 symptômes × 6 contextes = 240 titres. On se limite à 120 : au-delà, le
  // tirage sans doublon épuiserait les titres des services les plus fréquents.
  if (nombre > 120) {
    throw new Error('Au plus 120 incidents, pour éviter les titres en double.');
  }

  const h = creerHasard(graine);
  const titres = new Set<string>();
  // Trié par date : les identifiants en base suivent l'ordre chronologique.
  return Array.from({ length: nombre }, () => tirerCreation(h, reference))
    .sort((a, b) => a.getTime() - b.getTime())
    .map((dateCreation, i) => {
      const { source, ...incident } = genererIncident(
        h,
        reference,
        dateCreation,
        titres,
      );
      const repere = `[SYN-${String(i + 1).padStart(4, '0')}]`;
      return {
        ...incident,
        description: `${source}. ${IMPACTS[incident.priorite]}. ${repere}`,
      };
    });
}
