# Architecture et cas d'utilisation CloudGuard — v1

Ticket : **TP1-03 · Schéma frontend → API → base + cas d'utilisation**.

Les diagrammes sont écrits en [Mermaid](https://mermaid.js.org/) : GitHub les affiche
directement, et on les modifie comme du texte. Le modèle de données est décrit dans
[docs/database/mcd-mld.md](../database/mcd-mld.md).

## Sommaire

1. [Schéma d'architecture](#1-schéma-darchitecture)
2. [Acteurs](#2-acteurs)
3. [Cas d'utilisation « créer et suivre un incident »](#3-cas-dutilisation--créer-et-suivre-un-incident-)
4. [Droits par rôle](#4-droits-par-rôle)
5. [Description des cas principaux](#5-description-des-cas-principaux)

## 1. Schéma d'architecture

Trois briques, chacune dans son conteneur Docker, en local pour le TP1 :

```mermaid
flowchart LR
    user["👤 Utilisateur<br/>(navigateur web)"]

    subgraph front["Dépôt cloudguard-frontend"]
        next["<b>Frontend</b><br/>Next.js (React, TypeScript)<br/>:3000"]
    end

    subgraph back["Dépôt cloudguard-backend"]
        api["<b>API REST</b><br/>NestJS (TypeScript)<br/>:4000 /api"]
        db[("<b>Base de données</b><br/>PostgreSQL 17<br/>:5432<br/>volume pgdata")]
    end

    user -- "HTTP<br/>pages web" --> next
    user -- "HTTP JSON<br/>appels depuis le navigateur<br/>(NEXT_PUBLIC_API_URL)" --> api
    next -- "HTTP JSON<br/>Server Components<br/>(API_URL_INTERNAL)" --> api
    api -- "SQL via TypeORM<br/>(DB_HOST, DB_PASSWORD…)" --> db
```

| Brique | Technologie | Rôle | Port local |
|--------|-------------|------|------------|
| Frontend | Next.js (React, TypeScript, Tailwind) | Écrans : connexion, déclaration et liste des incidents. Aucune donnée simulée : tout passe par l'API. | 3000 |
| API REST | NestJS (TypeScript) | Authentification, règles de gestion (statut `OPEN` à la création, priorités autorisées…), accès à la base. Préfixe `/api`, CORS limité à l'URL du frontend. | 4000 |
| Base | PostgreSQL 17 | Stockage persistant des 4 tables (volume Docker `pgdata` : les données survivent au redémarrage). | 5432 (non exposé en production) |

**Principes :**
- Le frontend **ne parle jamais directement à la base** : tout passe par l'API.
- Les **secrets** (mot de passe de la base, clé de signature des jetons) sont uniquement
  dans des variables d'environnement (`.env`, non versionné).
- Seule l'API connaît le schéma de la base.

**Routes REST prévues au TP1 :**

| Méthode | Route | Accès | Ticket |
|---------|-------|-------|--------|
| GET  | `/api/health` | public | TP1-05 |
| POST | `/api/auth/login` | public | TP1-07 |
| POST | `/api/auth/logout` | public | TP1-07 |
| GET  | `/api/auth/me` | authentifié | TP1-07 |
| GET  | `/api/services` | authentifié | TP1-09 |
| GET  | `/api/incidents` | authentifié (liste + filtres `statut`, `priorite`, `serviceId`) | TP1-09 |
| POST | `/api/incidents` | authentifié | TP1-09 |

Toute route métier appelée sans authentification répond **401**.

**Session (TP1-07)** : à la connexion, l'API signe un jeton JWT (HS256, clé `JWT_SECRET` lue
dans l'environnement, durée `JWT_EXPIRES_IN`) contenant uniquement l'identifiant et le rôle,
et le dépose dans un cookie `cloudguard_session` **`HttpOnly`** (illisible par le JavaScript
de la page, donc pas volable par XSS) et **`SameSite=Lax`** (pas envoyé par un formulaire
d'un autre site, limite le CSRF). `Secure` est activé en production (`COOKIE_SECURE=true`).
Un guard global protège **toutes** les routes ; seules celles marquées `@Public()`
(`/health`, `/auth/login`, `/auth/logout`) en sont exemptées, donc une nouvelle route est
protégée par défaut.

## 2. Acteurs

| Acteur | Description |
|--------|-------------|
| **Visiteur non authentifié** | Personne qui arrive sur l'application sans être connectée. Elle ne peut que se connecter. |
| **Utilisateur authentifié** | Acteur abstrait : tout utilisateur connecté, quel que soit son rôle. ADMIN, TECHNICIAN et SUPERVISOR en héritent. |
| **TECHNICIAN** | Technicien : traite les incidents qui lui sont affectés. |
| **SUPERVISOR** | Superviseur : pilote le traitement, affecte les incidents et fixe les priorités. |
| **ADMIN** | Administrateur : gère les comptes et la liste des services. |

## 3. Cas d'utilisation « créer et suivre un incident »

Lecture : un acteur relié à un cas peut le réaliser ; une flèche « hérite de » signifie que
l'acteur peut aussi faire tout ce que fait l'acteur parent. `«include»` : le cas inclut
toujours l'autre cas.

```mermaid
flowchart LR
    V["👤 Visiteur<br/>non authentifié"]
    U["👤 Utilisateur<br/>authentifié"]
    T["👤 TECHNICIAN"]
    S["👤 SUPERVISOR"]
    A["👤 ADMIN"]

    T -- "hérite de" --> U
    S -- "hérite de" --> U
    A -- "hérite de" --> U

    subgraph SYS["Système CloudGuard"]
        UC1(["Se connecter"])
        UC2(["Consulter son profil"])
        UC3(["Déclarer un incident"])
        UC4(["Consulter la liste des incidents<br/>(filtres)"])
        UC5(["Consulter le détail<br/>et l'historique d'un incident"])
        UC6(["Mettre à jour le statut<br/>d'un incident affecté"])
        UC7(["Affecter un incident<br/>à un technicien"])
        UC8(["Modifier la priorité<br/>d'un incident"])
        UC9(["Gérer les services"])
        UC10(["Gérer les utilisateurs"])
        UC11(["Enregistrer une ligne<br/>d'historique"])
    end

    V --- UC1
    U --- UC2
    U --- UC3
    U --- UC4
    U --- UC5
    T --- UC6
    S --- UC7
    S --- UC8
    A --- UC9
    A --- UC10

    UC3 -. "«include»" .-> UC11
    UC6 -. "«include»" .-> UC11
    UC7 -. "«include»" .-> UC11
    UC8 -. "«include»" .-> UC11
```

**Périmètre par TP :**

| Cas | TP1 (socle local) | Plus tard |
|-----|:-----------------:|:---------:|
| UC1 Se connecter | ✅ TP1-07 / TP1-10 | |
| UC2 Consulter son profil | ✅ TP1-07 (`/api/auth/me`) | |
| UC3 Déclarer un incident | ✅ TP1-09 / TP1-10 | |
| UC4 Consulter la liste des incidents | ✅ TP1-09 / TP1-10 | |
| UC5 Consulter le détail et l'historique | | ✅ |
| UC6 Mettre à jour le statut | | ✅ |
| UC7 Affecter un incident | | ✅ |
| UC8 Modifier la priorité | | ✅ |
| UC9 Gérer les services | données de test (TP1-06) | ✅ |
| UC10 Gérer les utilisateurs | comptes de test (TP1-06) | ✅ |
| UC11 Enregistrer une ligne d'historique | | ✅ |

## 4. Droits par rôle

> **Proposition v1, à valider par l'équipe.** Aucun ticket ne fixe encore les droits exacts
> de chaque rôle ; cette répartition servira de base aux contrôles d'accès de l'API.

| Cas d'utilisation | Visiteur | TECHNICIAN | SUPERVISOR | ADMIN |
|-------------------|:--------:|:----------:|:----------:|:-----:|
| Se connecter | ✅ | ✅ | ✅ | ✅ |
| Consulter son profil | ❌ | ✅ | ✅ | ✅ |
| Déclarer un incident | ❌ | ✅ | ✅ | ✅ |
| Consulter la liste / le détail des incidents | ❌ | ✅ | ✅ | ✅ |
| Mettre à jour le statut d'un incident | ❌ | ✅ (incidents qui lui sont affectés) | ❌ | ❌ |
| Affecter un incident à un technicien | ❌ | ❌ | ✅ | ❌ |
| Modifier la priorité | ❌ | ❌ | ✅ | ❌ |
| Gérer les services | ❌ | ❌ | ❌ | ✅ |
| Gérer les utilisateurs | ❌ | ❌ | ❌ | ✅ |

## 5. Description des cas principaux

### UC1 · Se connecter

- **Acteur** : visiteur non authentifié.
- **Scénario nominal** : le visiteur saisit son email et son mot de passe ; l'API vérifie le
  mot de passe haché (RG11) et dépose un cookie de session ; le frontend affiche la
  liste des incidents.
- **Erreur** : email inconnu ou mauvais mot de passe → refus (401), message générique sans
  préciser lequel des deux est faux.

### UC3 · Déclarer un incident

- **Acteur** : utilisateur authentifié (tout rôle).
- **Précondition** : être connecté (sinon 401).
- **Scénario nominal** :
  1. l'utilisateur ouvre le formulaire et saisit titre, description, priorité et service ;
  2. l'API valide les champs (priorité parmi `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`, service existant) ;
  3. l'API crée l'incident **au statut `OPEN`** (RG4), avec `cree_id` = utilisateur connecté et
     sans affectation ;
  4. une ligne d'historique `CREATION` est enregistrée (UC11) ;
  5. l'incident apparaît dans la liste.
- **Erreurs** : champ manquant, priorité inconnue ou service inexistant → refus (400), rien
  n'est créé.
- **Implémentation (TP1-09)** : `POST /api/incidents`. Les champs `statut`, déclarant et
  affectation éventuellement envoyés par le client sont ignorés : c'est l'API qui les fixe.
  L'incident et sa ligne d'historique sont écrits dans la même transaction.

### UC4 · Consulter la liste des incidents

- **Acteur** : utilisateur authentifié (tout rôle).
- **Scénario nominal** : l'utilisateur affiche la liste ; il peut filtrer par statut, priorité
  ou service. La liste reste identique après rechargement de la page ou redémarrage de
  l'application (données en base).

### UC6 · Mettre à jour le statut d'un incident affecté

- **Acteur** : TECHNICIAN.
- **Scénario nominal** : le technicien fait passer un incident qui lui est affecté de `OPEN` à
  `IN_PROGRESS`, puis à `RESOLVED` ; la date de résolution est renseignée au passage à
  `RESOLVED` (RG7) ; chaque changement crée une ligne d'historique (UC11).
