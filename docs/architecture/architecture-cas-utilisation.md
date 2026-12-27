# Architecture et cas d'utilisation CloudGuard — v1

Ticket : **TP1-03 · Schéma frontend → API → base + cas d'utilisation**.

Les diagrammes sont écrits en [Mermaid](https://mermaid.js.org/) : GitHub les affiche
directement, et on les modifie comme du texte. Le modèle de données est décrit dans
[docs/database/mcd-mld.md](../database/mcd-mld.md), le diagramme de classes et les diagrammes
de séquence (TP2-09) dans [diagrammes-uml.md](diagrammes-uml.md).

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

    user -- "HTTP<br/>pages web et /api<br/>(même origine)" --> next
    next -- "HTTP JSON<br/>relais de /api<br/>(API_PROXY_TARGET)" --> api
    api -- "SQL via TypeORM<br/>(DB_HOST, DB_PASSWORD…)" --> db
```

| Brique | Technologie | Rôle | Port local |
|--------|-------------|------|------------|
| Frontend | Next.js (React, TypeScript, Tailwind) | Écrans : connexion, déclaration et liste des incidents. Aucune donnée simulée : tout passe par l'API. | 3000 |
| API REST | NestJS (TypeScript) | Authentification, règles de gestion (statut `OPEN` à la création, priorités autorisées…), accès à la base. Préfixe `/api`, CORS limité à l'URL du frontend. | 4000 |
| Base | PostgreSQL 17 | Stockage persistant des 4 tables (volume Docker `pgdata` : les données survivent au redémarrage). | 5432 (non exposé en production) |

**Principes :**
- Le frontend **ne parle jamais directement à la base** : tout passe par l'API.
- Le **navigateur n'appelle que le frontend** : le serveur Next relaie `/api/*` vers l'API
  (`src/proxy.ts`, TP3-03). Tout est sur la même origine, donc CORS n'intervient pas.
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
| **SUPERVISOR** | Superviseur : consulte les incidents et les indicateurs, en lecture seule. |
| **ADMIN** | Administrateur : gère les affectations et les priorités, pilote l'ensemble des incidents, gère les comptes et les services. |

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
        UC12(["Consulter les indicateurs"])
    end

    V --- UC1
    U --- UC2
    T --- UC3
    A --- UC3
    U --- UC4
    U --- UC5
    T --- UC6
    A --- UC6
    A --- UC7
    A --- UC8
    S --- UC12
    A --- UC12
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
| UC5 Consulter le détail et l'historique | | ✅ TP2-02 |
| UC6 Mettre à jour le statut | | ✅ TP2-02 |
| UC7 Affecter un incident | | ✅ TP2-02 |
| UC8 Modifier la priorité | | ✅ TP2-02 |
| UC9 Gérer les services | données de test (TP1-06) | ✅ |
| UC10 Gérer les utilisateurs | comptes de test (TP1-06) | ✅ |
| UC11 Enregistrer une ligne d'historique | ligne `CREATION` (TP1-09) | ✅ TP2-02 |
| UC12 Consulter les indicateurs | | ✅ TP2-04 |

## 4. Droits par rôle

Les droits de chaque rôle sont fixés par la **[matrice des droits](../matrice-droits.md)**
(TP2-01), qui remplace la proposition v1 de cette section. En résumé : l'ADMIN affecte et
change la priorité, le TECHNICIAN fait avancer le statut des incidents **qui lui sont
affectés**, le SUPERVISOR consulte (incidents et indicateurs) sans rien créer ni modifier.
Les contrôles sont faits par l'API (403), pas seulement par l'interface.

## 5. Description des cas principaux

### UC1 · Se connecter

- **Acteur** : visiteur non authentifié.
- **Scénario nominal** : le visiteur saisit son email et son mot de passe ; l'API vérifie le
  mot de passe haché (RG11) et dépose un cookie de session ; le frontend affiche la
  liste des incidents.
- **Erreur** : email inconnu ou mauvais mot de passe → refus (401), message générique sans
  préciser lequel des deux est faux.

### UC3 · Déclarer un incident

- **Acteurs** : ADMIN, TECHNICIAN (matrice des droits ; SUPERVISOR → 403).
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

- **Acteurs** : TECHNICIAN (seulement les incidents qui lui sont affectés, sinon 403), ADMIN.
- **Implémentation (TP2-02)** : `PATCH /api/incidents/:id` avec `{ "statut": … }` ; affectation
  (UC7, `assigned_to`) et priorité (UC8, `priorite`) par la même route, ADMIN uniquement.
- **Scénario nominal** : le technicien fait passer un incident qui lui est affecté de `OPEN` à
  `IN_PROGRESS`, puis à `RESOLVED` ; la date de résolution est renseignée au passage à
  `RESOLVED` (RG7) ; chaque changement crée une ligne d'historique (UC11).
