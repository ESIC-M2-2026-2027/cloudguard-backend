# Diagrammes UML CloudGuard — classes et séquences

Ticket : **TP2-09 · Diagrammes UML : classes et séquences + modèle de données final**.

Les diagrammes décrivent le code tel qu'il est fusionné dans `develop` à la fin du TP2
(TP2-02 modification des incidents, TP2-03 historique, TP2-04 indicateurs). Ils sont écrits en
[Mermaid](https://mermaid.js.org/) : GitHub les affiche directement, et on les modifie comme du
texte. Le modèle de données (MCD, MLD, dictionnaire) est dans
[docs/database/mcd-mld.md](../database/mcd-mld.md), les droits par rôle dans
[docs/matrice-droits.md](../matrice-droits.md).

## Sommaire

1. [Diagramme de classes](#1-diagramme-de-classes)
2. [Séquence : création d'un incident](#2-séquence--création-dun-incident)
3. [Séquence : modification du statut](#3-séquence--modification-du-statut)
4. [Séquence : consultation des statistiques](#4-séquence--consultation-des-statistiques)

## Conventions communes aux séquences

- Le **navigateur** appelle `/api` sur le frontend, qui relaie vers l'API (`API_PROXY_TARGET`) avec
  le cookie de session `cloudguard_session` (`HttpOnly`), voir
  [l'architecture](architecture-cas-utilisation.md). Ce relais n'est pas répété dans les schémas.
- Chaque requête passe d'abord par deux **guards globaux** de NestJS :
  `AuthGuard` (cookie absent ou jeton invalide → **401**), puis `RolesGuard` (rôle non prévu par
  `@Roles(...)` → **403**). Une route est donc protégée par défaut.
- Les données d'entrée sont validées par `ValidationPipe` (DTO `class-validator`) : champ
  manquant ou valeur interdite → **400** avant d'atteindre le service.

## 1. Diagramme de classes

Classes du backend (NestJS). Les quatre **entités** TypeORM correspondent aux quatre tables du
MLD ; les **services** portent les règles métier ; les **contrôleurs** exposent les routes REST.
Les noms d'attributs sont ceux du code TypeScript ; la colonne SQL est indiquée entre crochets quand
elle diffère.

```mermaid
classDiagram
    direction TB

    class Utilisateur {
        <<entity>>
        +id: number [id_utilisateur]
        +nom: string
        +prenom: string
        +email: string
        +role: Role
        -motDePasse: string [mot_de_passe] hash bcrypt jamais renvoyé
    }
    class Service {
        <<entity>>
        +id: number [id_service]
        +nom: string
        +description: string | null
    }
    class Incident {
        <<entity>>
        +id: number [id_incident]
        +titre: string
        +description: string
        +priorite: Priorite
        +statut: Statut = OPEN
        +dateCreation: Date
        +dateResolution: Date | null
        +dateMiseAJour: Date
    }
    class Historique {
        <<entity>>
        +id: number [id_historique]
        +action: ActionHistorique
        +date: Date
        +ancienneValeur: string | null
        +nouvelleValeur: string | null
    }

    class Role {
        <<enumeration>>
        ADMIN
        TECHNICIAN
        SUPERVISOR
    }
    class Priorite {
        <<enumeration>>
        LOW
        MEDIUM
        HIGH
        CRITICAL
    }
    class Statut {
        <<enumeration>>
        OPEN
        IN_PROGRESS
        RESOLVED
    }
    class ActionHistorique {
        <<enumeration>>
        CREATION
        AFFECTATION
        CHANGEMENT_PRIORITE
        CHANGEMENT_STATUT
    }

    Incident "0..*" --> "1" Utilisateur : creePar (cree_id)
    Incident "0..*" --> "0..1" Utilisateur : affecteA (affecte_id)
    Incident "0..*" --> "1" Service : service (id_service)
    Historique "0..*" --> "1" Incident : incident (id_incident)
    Historique "0..*" --> "1" Utilisateur : changePar (change_par_id)

    Utilisateur ..> Role
    Incident ..> Priorite
    Incident ..> Statut
    Historique ..> ActionHistorique
```

```mermaid
classDiagram
    direction LR

    class AuthService {
        <<service>>
        +login(email, motDePasse) Promise~token, profil~
        +me(id) Promise~Profil~
    }
    class IncidentsService {
        <<service>>
        +list(filtres) Promise~IncidentResponse[]~
        +create(dto, utilisateurId) Promise~IncidentResponse~
        +get(id, user) Promise~IncidentDetailResponse~
        +history(id) Promise~HistoriqueResponse[]~
        +update(id, dto, user) Promise~IncidentDetailResponse~
        -lireHistorique(id) Promise~HistoriqueResponse[]~
    }
    class IncidentRegles {
        <<module, fonctions pures>>
        +STATUT_SUIVANT: OPEN→IN_PROGRESS→RESOLVED
        +actionsPermises(user, incident) ActionsPermises
        +verifierModification(user, incident, modif) void
    }
    class StatsService {
        <<service>>
        +calculer() Promise~StatsResponse~
    }
    class HealthService {
        <<service>>
        +check() Promise~HealthStatus~
        -pingDatabase() Promise~up | down~
    }

    class AuthController {
        <<controller /api/auth>>
        +login(body, res) POST /login
        +logout(res) POST /logout
        +me(req) GET /me
    }
    class IncidentsController {
        <<controller /api/incidents>>
        +list(filtres) GET /
        +create(dto, user) POST /
        +get(id, user) GET /:id
        +history(id) GET /:id/history
        +update(id, dto, user) PATCH /:id
    }
    class StatsController {
        <<controller /api/stats>>
        +get() GET /
    }
    class ServicesController {
        <<controller /api/services>>
        +list() GET /
    }
    class TechniciensController {
        <<controller /api/techniciens>>
        +list() GET /
    }

    class AuthGuard {
        <<guard global>>
        +canActivate(context) Promise~boolean~
    }
    class RolesGuard {
        <<guard global>>
        +canActivate(context) boolean
    }

    AuthController --> AuthService
    IncidentsController --> IncidentsService
    StatsController --> StatsService
    IncidentsService ..> IncidentRegles : vérifie les droits et le cycle de vie
    IncidentsService ..> Incident : lit / écrit
    IncidentsService ..> Historique : écrit une ligne par modification
    StatsService ..> Incident : requêtes SQL d'agrégation
    StatsService ..> Service : requêtes SQL d'agrégation
    AuthService ..> Utilisateur : lit (bcrypt.compare)
    AuthGuard <.. RolesGuard : s'exécute après
```

**Lecture des multiplicités** (identiques aux cardinalités du MCD) :

| Association | Multiplicité | Règle |
|---|---|---|
| Incident → Utilisateur (`creePar`) | `0..*` → `1` | un incident est déclaré par exactement un utilisateur (RG1) |
| Incident → Utilisateur (`affecteA`) | `0..*` → `0..1` | affectation facultative, à un TECHNICIAN uniquement (RG2, RG16) |
| Incident → Service | `0..*` → `1` | un incident concerne exactement un service (RG3) |
| Historique → Incident | `0..*` → `1` | une ligne d'historique appartient à un seul incident (RG8) |
| Historique → Utilisateur (`changePar`) | `0..*` → `1` | une ligne est renseignée par l'auteur de la modification (RG9) |

## 2. Séquence : création d'un incident

Cas d'utilisation UC3 · route `POST /api/incidents` (TP1-09). Réservée à ADMIN et TECHNICIAN.

```mermaid
sequenceDiagram
    autonumber
    actor U as Utilisateur (ADMIN ou TECHNICIAN)
    participant F as Frontend Next.js<br/>/incidents/nouveau
    participant G as AuthGuard + RolesGuard
    participant C as IncidentsController
    participant S as IncidentsService
    participant DB as PostgreSQL

    U->>F: remplit titre, description, priorité, service
    F->>G: POST /api/incidents {titre, description, priorite, serviceId}<br/>cookie de session
    alt pas de session valide
        G-->>F: 401 Authentification requise
    else rôle SUPERVISOR
        G-->>F: 403 Action non autorisée pour votre rôle
    else champ manquant ou priorité inconnue (ValidationPipe)
        G-->>F: 400 détail de l'erreur
    end
    G->>C: create(dto, user)
    C->>S: create(dto, user.id)
    S->>DB: BEGIN
    S->>DB: SELECT service WHERE id_service = serviceId
    alt service inexistant
        S->>DB: ROLLBACK
        S-->>F: 400 Service inexistant
    end
    S->>DB: INSERT incident (statut = OPEN, cree_id = user.id, affecte_id = NULL)
    S->>DB: INSERT historique (CREATION,<br/>NULL → OPEN, change_par_id = user.id)
    S->>DB: COMMIT
    S-->>C: incident créé
    C-->>F: 201 Created + incident
    F-->>U: retour à la liste, le nouvel incident apparaît (Ouvert)
```

Points clés :
- le **statut** est toujours fixé à `OPEN` par l'API (RG4) : un statut envoyé par le client est
  ignoré, de même que le déclarant et l'affectation ;
- l'incident et sa ligne d'historique `CREATION` sont écrits **dans la même transaction** (RG8) :
  soit les deux existent, soit aucun.

## 3. Séquence : modification du statut

Cas d'utilisation UC6 · route `PATCH /api/incidents/:id` (TP2-02, historique TP2-03). Exemple : le
technicien affecté fait passer l'incident de `IN_PROGRESS` à `RESOLVED`. L'affectation (UC7) et la
priorité (UC8) suivent le même chemin, avec une ligne `AFFECTATION` ou `CHANGEMENT_PRIORITE`.

```mermaid
sequenceDiagram
    autonumber
    actor T as TECHNICIAN affecté
    participant F as Frontend Next.js<br/>/incidents/:id
    participant G as AuthGuard + RolesGuard
    participant C as IncidentsController
    participant S as IncidentsService
    participant R as IncidentRegles
    participant DB as PostgreSQL

    T->>F: clique « Marquer comme résolu »
    F->>G: PATCH /api/incidents/42 {statut: RESOLVED}<br/>cookie de session
    alt pas de session valide
        G-->>F: 401
    end
    G->>C: update(42, dto, user)
    C->>S: update(42, dto, user)
    S->>DB: BEGIN
    S->>DB: SELECT incident 42 FOR UPDATE (verrou)
    alt incident inconnu
        S-->>F: 404 Incident introuvable
    end
    S->>R: verifierModification(user, état, {statut: RESOLVED})
    alt rôle SUPERVISOR, ou technicien non affecté à l'incident
        R-->>F: 403 Action non autorisée pour votre rôle (ROLLBACK)
    else incident déjà RESOLVED, ou étape sautée (OPEN → RESOLVED)
        R-->>F: 400 Transition non autorisée (ROLLBACK)
    end
    R-->>S: modification autorisée
    S->>DB: UPDATE incident SET statut = RESOLVED,<br/>date_resolution = now(), date_mise_a_jour = now()
    S->>DB: INSERT historique (CHANGEMENT_STATUT,<br/>IN_PROGRESS → RESOLVED, change_par_id = user.id)
    S->>DB: COMMIT
    S->>DB: SELECT incident 42 + historique
    S->>R: actionsPermises(user, incident)
    S-->>C: fiche à jour (incident, historique, actions permises)
    C-->>F: 200 OK
    F-->>T: badge « Résolu », nouvelle ligne dans l'historique, plus aucun bouton d'action
```

Points clés :
- les règles sont dans **`incident-regles.ts`** (fonctions pures, testées sans base) : d'abord les
  **droits** (403), ensuite le **cycle de vie** (400) ;
- le cycle est **strictement séquentiel** `OPEN → IN_PROGRESS → RESOLVED` (RG13) ; un incident
  `RESOLVED` ne peut plus être modifié (RG14) ; un incident ne passe `IN_PROGRESS` que s'il est
  affecté (RG15) ;
- la ligne de l'incident est **verrouillée** (`FOR UPDATE`) : deux modifications simultanées ne se
  croisent pas ;
- la date de résolution est renseignée au passage à `RESOLVED` (RG7) ; la ligne d'historique est
  écrite dans la même transaction (RG8).

## 4. Séquence : consultation des statistiques

Cas d'utilisation UC12 · route `GET /api/stats` et page `/tableau-de-bord` (TP2-04). Réservée à
ADMIN et SUPERVISOR. Les requêtes SQL et la définition de chaque indicateur sont décrites dans la
spécification des indicateurs (TP2-04).

```mermaid
sequenceDiagram
    autonumber
    actor S as SUPERVISOR (ou ADMIN)
    participant F as Frontend Next.js<br/>/tableau-de-bord
    participant G as AuthGuard + RolesGuard
    participant C as StatsController
    participant SV as StatsService
    participant DB as PostgreSQL

    S->>F: ouvre « Tableau de bord » (ou clique « Actualiser »)
    F->>G: GET /api/stats<br/>cookie de session
    alt pas de session valide
        G-->>F: 401
    else rôle TECHNICIAN
        G-->>F: 403 Action non autorisée pour votre rôle
        F-->>S: « Le tableau de bord est réservé aux administrateurs et aux superviseurs »
    end
    G->>C: get()
    C->>SV: calculer()
    SV->>DB: BEGIN ISOLATION LEVEL REPEATABLE READ
    SV->>DB: total — COUNT(*) (indicateur 1)
    SV->>DB: par statut — VALUES + LEFT JOIN (indicateur 3)
    SV->>DB: par priorité — VALUES + LEFT JOIN (indicateur 2)
    SV->>DB: CRITICAL non résolus, plus ancien d'abord (indicateur 4)
    SV->>DB: par service — service LEFT JOIN incident (indicateur 5)
    SV->>DB: délai moyen de résolution par priorité (indicateur 6)
    SV->>DB: COMMIT
    SV->>SV: complète les catégories absentes (0 ou null)<br/>ajoute genereLe = heure du calcul
    SV-->>C: StatsResponse
    C-->>F: 200 OK (JSON)
    F-->>S: chiffres clés, alerte critiques, répartitions,<br/>par service, délais, « calculés le … »
```

Points clés :
- **aucune valeur codée en dur** : tout est recalculé depuis la base à chaque appel ; l'heure
  `genereLe` affichée sur la page le prouve dans la démo « avant / après » ;
- les six requêtes s'exécutent dans **une seule transaction `REPEATABLE READ`** : elles voient la
  base au même instant, donc les répartitions retombent toujours sur le total ;
- **toutes les catégories sont présentes**, même à 0 (listes fixes `VALUES` + `LEFT JOIN`), et un
  délai non calculable vaut `null`, affiché « — » ;
- le lien « Tableau de bord » est masqué pour un TECHNICIAN, mais c'est **l'API qui refuse** (403).
