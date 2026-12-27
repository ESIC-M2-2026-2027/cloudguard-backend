# Modèle de données CloudGuard — MCD et MLD v2

Tickets : **TP1-02 · MCD et MLD v1**, mis à jour en **TP2-09** selon la base réelle (voir
[Historique des versions](#6-historique-des-versions)).
Ce document est la référence pour la création des tables (ticket TP1-06) :
**le MLD doit correspondre exactement aux tables créées en base.**
Les tables sont définies par les entités TypeORM de `src/database/entities/`.
Toute modification du schéma passe par une mise à jour de ce fichier dans la même Pull Request.

Les diagrammes sont écrits en [Mermaid](https://mermaid.js.org/) : GitHub les affiche
directement, et on les modifie comme du texte.

## Sommaire

1. [Règles de gestion](#1-règles-de-gestion)
2. [MCD (Merise)](#2-mcd-merise)
3. [MLD](#3-mld)
4. [Dictionnaire de données](#4-dictionnaire-de-données)
5. [Passage du MCD au MLD](#5-passage-du-mcd-au-mld)
6. [Historique des versions](#6-historique-des-versions)

## 1. Règles de gestion

| N°   | Règle |
|------|-------|
| RG1  | Un incident est **déclaré par un et un seul** utilisateur. Un utilisateur peut déclarer **zéro ou plusieurs** incidents. |
| RG2  | Un incident est **affecté à au plus un** utilisateur : l'affectation est **facultative** (`affecte_id` peut être vide). Un utilisateur peut avoir zéro ou plusieurs incidents affectés. |
| RG3  | Un incident **concerne un et un seul** service. Un service peut être concerné par zéro ou plusieurs incidents. |
| RG4  | Un incident est **toujours créé au statut `OPEN`**, avec sa date de création ; sa date de résolution est vide. |
| RG5  | Priorités autorisées : **`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`**. Toute autre valeur est refusée. |
| RG6  | Statuts autorisés : **`OPEN`, `IN_PROGRESS`, `RESOLVED`**. Toute autre valeur est refusée. |
| RG7  | La date de résolution est renseignée quand l'incident passe au statut `RESOLVED`. La date de mise à jour change à chaque modification. |
| RG8  | Chaque modification d'un incident crée **une ligne d'historique** (action, ancienne valeur, nouvelle valeur, date). Une ligne d'historique appartient à **un et un seul** incident. |
| RG9  | Chaque ligne d'historique est **renseignée par un et un seul** utilisateur (celui qui a fait la modification). |
| RG10 | Rôles autorisés : **`ADMIN`, `TECHNICIAN`, `SUPERVISOR`** (acteurs définis en TP1-03). |
| RG11 | L'email d'un utilisateur est **unique**. Le mot de passe est stocké **haché**, jamais en clair (TP1-07). |
| RG12 | Le nom d'un service est **unique**. |
| RG13 | Le statut suit un cycle **strictement séquentiel** : `OPEN` → `IN_PROGRESS` → `RESOLVED`. Aucune étape ne peut être sautée ni annulée (TP2-02). |
| RG14 | Un incident `RESOLVED` est **clos** : il ne peut plus être modifié (statut, priorité, affectation). |
| RG15 | Un incident ne peut passer `IN_PROGRESS` que s'il est **affecté** ; un incident en cours reste affecté. |
| RG16 | Un incident ne peut être affecté qu'à un utilisateur de rôle **`TECHNICIAN`**. |

RG13 à RG16 sont appliquées par l'API (`src/incidents/incident-regles.ts`), pas par des
contraintes de la base. Les droits par rôle sont dans [la matrice des droits](../matrice-droits.md).

## 2. MCD (Merise)

Cardinalités au format Merise `min,max`, écrites côté entité :
« un UTILISATEUR déclare **0,N** INCIDENT », « un INCIDENT est déclaré par **1,1** UTILISATEUR ».
Les identifiants sont soulignés.

```mermaid
flowchart LR
    U["<b>UTILISATEUR</b><br/><u>id_utilisateur</u><br/>nom<br/>prenom<br/>email<br/>role<br/>mot_de_passe"]
    I["<b>INCIDENT</b><br/><u>id_incident</u><br/>titre<br/>description<br/>priorite<br/>statut<br/>date_creation<br/>date_resolution<br/>date_mise_a_jour"]
    S["<b>SERVICE</b><br/><u>id_service</u><br/>nom<br/>description"]
    H["<b>HISTORIQUE</b><br/><u>id_historique</u><br/>action<br/>date<br/>ancienne_valeur<br/>nouvelle_valeur"]

    declarer(["déclarer"])
    affecter(["être affecté"])
    concerner(["concerner"])
    posseder(["posséder"])
    renseigner(["renseigner"])

    U ---|"0,N"| declarer ---|"1,1"| I
    U ---|"0,N"| affecter ---|"0,1"| I
    I ---|"1,1"| concerner ---|"0,N"| S
    I ---|"0,N"| posseder ---|"1,1"| H
    U ---|"0,N"| renseigner ---|"1,1"| H
```

| Association  | Entité A    | Card. A | Card. B | Entité B   | Lecture |
|--------------|-------------|---------|---------|------------|---------|
| déclarer     | UTILISATEUR | 0,N     | 1,1     | INCIDENT   | un utilisateur déclare 0 à N incidents ; un incident est déclaré par exactement 1 utilisateur |
| être affecté | UTILISATEUR | 0,N     | 0,1     | INCIDENT   | un utilisateur a 0 à N incidents affectés ; un incident est affecté à 0 ou 1 utilisateur |
| concerner    | INCIDENT    | 1,1     | 0,N     | SERVICE    | un incident concerne exactement 1 service ; un service est concerné par 0 à N incidents |
| posséder     | INCIDENT    | 0,N     | 1,1     | HISTORIQUE | un incident possède 0 à N lignes d'historique ; une ligne appartient à exactement 1 incident |
| renseigner   | UTILISATEUR | 0,N     | 1,1     | HISTORIQUE | un utilisateur renseigne 0 à N lignes d'historique ; une ligne est renseignée par exactement 1 utilisateur |

## 3. MLD

Notation : **clé primaire** soulignée, **#clé étrangère**.

- **utilisateur** (<u>id_utilisateur</u>, nom, prenom, email, role, mot_de_passe)
- **service** (<u>id_service</u>, nom, description)
- **incident** (<u>id_incident</u>, titre, description, priorite, statut, date_creation, date_resolution, date_mise_a_jour, **#cree_id**, **#affecte_id**, **#id_service**)
  - `cree_id` → `utilisateur.id_utilisateur`
  - `affecte_id` → `utilisateur.id_utilisateur` (facultatif)
  - `id_service` → `service.id_service`
- **historique** (<u>id_historique</u>, action, date, ancienne_valeur, nouvelle_valeur, **#id_incident**, **#change_par_id**)
  - `id_incident` → `incident.id_incident`
  - `change_par_id` → `utilisateur.id_utilisateur`

```mermaid
erDiagram
    utilisateur {
        integer id_utilisateur PK
        varchar nom
        varchar prenom
        varchar email UK
        varchar role
        varchar mot_de_passe
    }
    service {
        integer id_service PK
        varchar nom UK
        text description
    }
    incident {
        integer id_incident PK
        varchar titre
        text description
        varchar priorite
        varchar statut
        timestamptz date_creation
        timestamptz date_resolution
        timestamptz date_mise_a_jour
        integer cree_id FK
        integer affecte_id FK
        integer id_service FK
    }
    historique {
        integer id_historique PK
        varchar action
        timestamptz date
        text ancienne_valeur
        text nouvelle_valeur
        integer id_incident FK
        integer change_par_id FK
    }

    utilisateur ||--o{ incident : "déclare (cree_id)"
    utilisateur |o--o{ incident : "est affecté (affecte_id)"
    service ||--o{ incident : "concerne (id_service)"
    incident ||--o{ historique : "possède (id_incident)"
    utilisateur ||--o{ historique : "renseigne (change_par_id)"
```

## 4. Dictionnaire de données

Types PostgreSQL. **Oblig.** = `NOT NULL`.

### utilisateur

| Colonne        | Type           | Oblig. | Contrainte |
|----------------|----------------|--------|------------|
| id_utilisateur | `integer`      | oui    | PK, auto-incrémenté |
| nom            | `varchar(100)` | oui    | |
| prenom         | `varchar(100)` | oui    | |
| email          | `varchar(255)` | oui    | UNIQUE (RG11) |
| role           | `varchar(20)`  | oui    | CHECK `ck_utilisateur_role` dans (`ADMIN`, `TECHNICIAN`, `SUPERVISOR`) (RG10) |
| mot_de_passe   | `varchar(255)` | oui    | hash bcrypt, jamais en clair (RG11) ; jamais renvoyé par l'API (`select: false`) |

### service

| Colonne     | Type           | Oblig. | Contrainte |
|-------------|----------------|--------|------------|
| id_service  | `integer`      | oui    | PK, auto-incrémenté |
| nom         | `varchar(100)` | oui    | UNIQUE (RG12) |
| description | `text`         | non    | |

### incident

| Colonne          | Type           | Oblig. | Contrainte |
|------------------|----------------|--------|------------|
| id_incident      | `integer`      | oui    | PK, auto-incrémenté |
| titre            | `varchar(200)` | oui    | |
| description      | `text`         | oui    | |
| priorite         | `varchar(10)`  | oui    | CHECK `ck_incident_priorite` dans (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`) (RG5) |
| statut           | `varchar(15)`  | oui    | CHECK `ck_incident_statut` dans (`OPEN`, `IN_PROGRESS`, `RESOLVED`), défaut `OPEN` (RG4, RG6) |
| date_creation    | `timestamptz`  | oui    | défaut `now()` |
| date_resolution  | `timestamptz`  | non    | renseignée par l'API au passage à `RESOLVED` (RG7) ; pas de contrainte en base |
| date_mise_a_jour | `timestamptz`  | oui    | défaut `now()`, mise à jour à chaque modification (RG7) |
| cree_id          | `integer`      | oui    | FK → `utilisateur.id_utilisateur` (RG1) |
| affecte_id       | `integer`      | **non**| FK → `utilisateur.id_utilisateur` (RG2) |
| id_service       | `integer`      | oui    | FK → `service.id_service` (RG3) |

### historique

| Colonne         | Type          | Oblig. | Contrainte |
|-----------------|---------------|--------|------------|
| id_historique   | `integer`     | oui    | PK, auto-incrémenté |
| action          | `varchar(50)` | oui    | `CREATION`, `AFFECTATION`, `CHANGEMENT_PRIORITE` ou `CHANGEMENT_STATUT` (valeurs écrites par l'API, pas de CHECK en base) |
| date            | `timestamptz` | oui    | défaut `now()` |
| ancienne_valeur | `text`        | non    | vide pour une création, voir le format ci-dessous |
| nouvelle_valeur | `text`        | non    | voir le format ci-dessous |
| id_incident     | `integer`     | oui    | FK → `incident.id_incident` (RG8) |
| change_par_id   | `integer`     | oui    | FK → `utilisateur.id_utilisateur` (RG9) |

**Contenu de `ancienne_valeur` / `nouvelle_valeur` selon l'action** (valeurs réelles écrites par l'API) :

| action | ancienne_valeur | nouvelle_valeur | Écrite par |
|---|---|---|---|
| `CREATION` | vide | `OPEN` | `POST /api/incidents` (TP1-09) |
| `AFFECTATION` | technicien précédent, « Prénom Nom » (vide si aucun) | nouveau technicien, « Prénom Nom » (vide si désaffecté) | `PATCH /api/incidents/:id` (TP2-02) |
| `CHANGEMENT_PRIORITE` | ancienne priorité, ex. `MEDIUM` | nouvelle priorité, ex. `HIGH` | `PATCH /api/incidents/:id` |
| `CHANGEMENT_STATUT` | ancien statut, ex. `IN_PROGRESS` | nouveau statut, ex. `RESOLVED` | `PATCH /api/incidents/:id` |

## 5. Passage du MCD au MLD

Règle appliquée : pour une association **0,N — 1,1** (ou **0,N — 0,1**), la clé primaire de
l'entité côté N devient une **clé étrangère** dans l'entité côté 1,1 (ou 0,1).
Aucune association n'est N — N, donc aucune table d'association n'est nécessaire.

| Association  | Devient                                         | Nullable |
|--------------|-------------------------------------------------|----------|
| déclarer     | `incident.cree_id` → `utilisateur`              | non (1,1) |
| être affecté | `incident.affecte_id` → `utilisateur`           | **oui** (0,1) |
| concerner    | `incident.id_service` → `service`               | non (1,1) |
| posséder     | `historique.id_incident` → `incident`           | non (1,1) |
| renseigner   | `historique.change_par_id` → `utilisateur`      | non (1,1) |

## 6. Historique des versions

| Version | Ticket | Changements |
|---|---|---|
| v1 | TP1-02 | MCD, MLD et dictionnaire de données initiaux ; tables créées par les entités TypeORM (TP1-06). |
| v2 | TP2-09 | Vérification contre la base réelle (`\d` sur chaque table) : tables, colonnes, types, clés et contraintes **identiques** au MLD v1. Ajouts : règles RG13 à RG16 du cycle de vie (TP2-02), noms des contraintes CHECK, liste exacte des 4 valeurs de `historique.action` et format des valeurs par action, précision que RG7 et RG13 à RG16 sont appliquées par l'API et non par la base. |

