# cloudguard-backend

API du projet **CloudGuard** : NestJS (TypeScript) + PostgreSQL 17, le tout dans Docker.

> Le frontend est dans le dépôt [`cloudguard-frontend`](https://github.com/ESIC-M2-2026-2027/cloudguard-frontend).

| Service    | URL locale                          |
|------------|-------------------------------------|
| API        | http://localhost:4000/api           |
| Santé      | http://localhost:4000/api/health    |
| PostgreSQL | localhost:5432                      |

## Prérequis

- **Docker Desktop** (lancé) et **git**. Pas besoin d'installer Node ni Postgres.
- **Accès au dépôt** : le dépôt est privé. Il faut avoir accepté l'invitation à
  l'organisation [ESIC-M2-2026-2027](https://github.com/ESIC-M2-2026-2027)
  (mail de GitHub ou https://github.com/orgs/ESIC-M2-2026-2027/invitation).
- **Clé SSH** ajoutée à votre compte GitHub
  ([guide GitHub](https://docs.github.com/fr/authentication/connecting-to-github-with-ssh/adding-a-new-ssh-key-to-your-github-account)).
  Test : `ssh -T git@github.com` doit répondre `Hi <votre-pseudo>!`.

## Démarrer (développement)

Cloner les deux dépôts côte à côte (le backend se lance en premier) :

```bash
mkdir CloudGuard && cd CloudGuard
git clone git@github.com:ESIC-M2-2026-2027/cloudguard-backend.git
git clone git@github.com:ESIC-M2-2026-2027/cloudguard-frontend.git
```

Puis lancer le backend :

```bash
cd cloudguard-backend
cp .env.example .env     # puis remplir DB_PASSWORD et JWT_SECRET dans .env (obligatoires)
docker compose up --build
```

Pas de clé SSH ? Cloner en HTTPS :
`git clone https://github.com/ESIC-M2-2026-2027/cloudguard-backend.git`
(GitHub demande alors un *personal access token* comme mot de passe, pas votre mot de passe de compte).

Le frontend se lance ensuite depuis son propre dossier : voir son
[README](https://github.com/ESIC-M2-2026-2027/cloudguard-frontend#readme).

Vérifier : http://localhost:4000/api/health →

```json
{ "status": "ok", "version": "0.0.1", "uptime": 12, "timestamp": "2026-12-16T14:00:00.000Z", "database": "up" }
```

Si PostgreSQL est injoignable, la route répond **503** avec `"status": "error"` et `"database": "down"`.

Le code est monté dans le conteneur : toute modification dans `src/` est rechargée
automatiquement.

## Données de test

Les 4 tables (`utilisateur`, `service`, `incident`, `historique`) sont créées au démarrage
de l'API en dev. Pour ajouter des services et des comptes fictifs, remplir `SEED_PASSWORD`
dans `.env`, relancer `docker compose up -d`, puis :

```bash
docker compose exec backend npm run seed
```

| Rôle         | Email                        |
|--------------|------------------------------|
| `ADMIN`      | `admin@cloudguard.test`       |
| `TECHNICIAN` | `technicien@cloudguard.test`  |
| `TECHNICIAN` | `technicien2@cloudguard.test` |
| `SUPERVISOR` | `superviseur@cloudguard.test` |

Les quatre comptes ont le mot de passe `SEED_PASSWORD`, haché en base avec bcrypt. Le script
est relançable sans créer de doublon et refuse de tourner en production. Toutes les données
sont synthétiques (`src/database/seed-data.ts`).

### Données de démonstration (TP3)

`npm run seed:demo` ajoute, **après** le seed ci-dessus, 40 incidents fictifs avec leur
historique (`src/database/seed-demo-data.ts`), répartis sur les 45 derniers jours.

Avec les images de production, depuis la VM (tables, comptes et incidents en une commande ;
`SEED_PASSWORD` doit être rempli dans `.env`) :

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml build backend
docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm \
  -e NODE_ENV=development -e DB_SYNCHRONIZE=true \
  backend sh -c "npm run seed && npm run seed:demo"
```

Les deux `-e` ne valent que pour ce conteneur ponctuel : les seeds refusent de tourner avec
`NODE_ENV=production`, et `DB_SYNCHRONIZE=true` crée les tables si la base est vide.

En développement, conteneurs lancés :

```bash
docker compose exec backend sh -c "npm run seed && npm run seed:demo"
```

Résultat : `Démo : 40 incidents ajoutés, 0 déjà présents.` Le script est relançable : il
n'ajoute que les incidents absents, reconnus à la référence `DEMO-xx` de leur description, et
ne touche pas à ceux qui ont été modifiés dans l'application. Les dates sont calculées au
premier chargement. `npm run seed`, lui, remet les mots de passe des comptes de test à
`SEED_PASSWORD`.

Sur une base sans autre incident, le tableau de bord (ADMIN ou SUPERVISOR) affiche :

| Indicateur | Valeur |
|------------|--------|
| Total | 40 |
| Statuts | 10 ouverts, 8 en cours, 22 résolus |
| Priorités | 7 critiques, 12 hautes, 13 moyennes, 8 basses |
| Critiques non résolus | 3 |

## Authentification

Toutes les routes exigent d'être connecté (sinon **401**), sauf `GET /api/health`,
`POST /api/auth/login` et `POST /api/auth/logout`. La session est un jeton JWT signé, stocké
dans un cookie `HttpOnly` / `SameSite=Lax` : le frontend n'y a jamais accès, il appelle l'API
avec `credentials: "include"`.

| Méthode | Route              | Réponse |
|---------|--------------------|---------|
| POST    | `/api/auth/login`  | 200 + cookie + profil ; 401 « Email ou mot de passe incorrect » ; 400 si champ manquant |
| GET     | `/api/auth/me`     | 200 profil `{ id, nom, prenom, email, role }` ; 401 sans session valide |
| POST    | `/api/auth/logout` | 204, efface le cookie |

Tester avec curl (après le seed) :

```bash
curl -i -c cookies.txt -H 'Content-Type: application/json' \
  -d '{"email":"admin@cloudguard.test","password":"<SEED_PASSWORD>"}' \
  http://localhost:4000/api/auth/login
curl -b cookies.txt http://localhost:4000/api/auth/me   # 200 + profil
curl http://localhost:4000/api/auth/me                  # 401
```

Pour rendre une nouvelle route accessible sans connexion, l'annoter avec `@Public()`
(`src/auth/public.decorator.ts`). Dans un contrôleur protégé, l'utilisateur connecté est
dans `req.user` (`{ id, role }`).

## Services et incidents

Routes réservées aux utilisateurs connectés, sinon **401**. Droits par rôle : voir la
[matrice des droits](docs/matrice-droits.md) (rôle non autorisé → **403**). Toute donnée invalide
donne **400** avec la liste des erreurs dans `message`.

| Méthode | Route            | Description |
|---------|------------------|-------------|
| GET     | `/api/services`  | services surveillés `{ id, nom, description }`, triés par nom |
| GET     | `/api/incidents` | incidents, plus récents d'abord ; filtres optionnels et combinables : `statut`, `priorite`, `serviceId` |
| POST    | `/api/incidents` | déclare un incident → **201** ; **ADMIN** et **TECHNICIAN** uniquement (SUPERVISOR → 403) |
| GET     | `/api/incidents/:id` | fiche : l'incident, son `historique` et les `actions` permises à l'utilisateur connecté ; **404** si inconnu |
| GET     | `/api/incidents/:id/history` | historique seul (plus ancien d'abord) ; **404** si inconnu |
| PATCH   | `/api/incidents/:id` | change le statut, la priorité ou l'affectation, selon le rôle (voir ci-dessous) |
| GET     | `/api/techniciens` | techniciens `{ id, nom, prenom }` pour l'affectation ; **ADMIN** uniquement, sinon 403 |

Corps de `POST /api/incidents` :

```json
{
  "titre": "Paiements refusés",
  "description": "La passerelle renvoie des erreurs 502.",
  "priorite": "CRITICAL",
  "serviceId": 20
}
```

- `titre` (200 caractères max.) et `description` obligatoires ; `priorite` parmi `LOW`, `MEDIUM`,
  `HIGH`, `CRITICAL` ; `serviceId` = l'`id` d'un service existant (voir `GET /api/services`,
  les identifiants dépendent de votre base).
- L'API fixe elle-même le **statut `OPEN`**, le **déclarant** (utilisateur connecté) et l'absence
  d'affectation : ces champs, s'ils sont envoyés, sont ignorés. Une ligne d'historique
  `CREATION` est enregistrée avec l'incident.
- Exemple de filtre : `GET /api/incidents?statut=OPEN&priorite=CRITICAL&serviceId=20`.
  Une valeur inconnue (`?priorite=URGENT`) donne 400.

### Modifier un incident (TP2-02)

Règles tirées de la [matrice des droits](docs/matrice-droits.md) (TP2-01).

Corps de `PATCH /api/incidents/:id`, au moins un champ (les autres, comme `titre`, sont ignorés) :

```json
{ "statut": "IN_PROGRESS", "priorite": "HIGH", "assigned_to": 2 }
```

| Modification | ADMIN | TECHNICIAN | SUPERVISOR |
|--------------|:-----:|:----------:|:----------:|
| `assigned_to` (id du technicien ; `null` pour désaffecter) | ✅ | ❌ | ❌ |
| `priorite` | ✅ | ❌ | ❌ |
| `statut` | ✅ | ✅ si l'incident **lui est affecté** | ❌ |

- Rôle non autorisé → **403** « Action non autorisée pour votre rôle ». Le contrôle est fait
  par l'API (`src/incidents/incident-regles.ts`), pas seulement par l'interface.
- Cycle **`OPEN` → `IN_PROGRESS` → `RESOLVED`**, une étape à la fois, sinon **400**. Un
  incident doit être affecté pour passer `IN_PROGRESS` et le rester ; au passage à
  `RESOLVED`, `dateResolution` est renseignée. Un incident résolu n'est plus modifiable.
- On n'affecte qu'à un technicien (`assigned_to` d'un autre rôle ou inconnu → 400).
- Chaque champ modifié écrit une ligne d'historique (`AFFECTATION`, `CHANGEMENT_PRIORITE`,
  `CHANGEMENT_STATUT`) avec son auteur, dans la même transaction.

## Tests


Tout lancer (lint, tests unitaires, tests end-to-end), à faire avant chaque Pull Request :

```bash
docker compose exec backend sh -c "npm run lint && npm test && npm run test:e2e"
```

Ou séparément :

```bash
docker compose exec backend npm run lint       # lint (oxlint)
docker compose exec backend npm test           # tests unitaires (src/**/*.spec.ts)
docker compose exec backend npm run test:e2e   # tests end-to-end (test/*.e2e-spec.ts)
docker compose exec backend npm run test:cov   # tests unitaires + couverture
```

Les tests **unitaires** n'ont besoin de rien d'autre. Les tests **end-to-end** démarrent l'API
complète contre la vraie base, il faut donc :

- les conteneurs lancés (`docker compose up -d`), base comprise ;
- `DB_PASSWORD` et `JWT_SECRET` remplis dans `.env` (sinon l'API refuse de démarrer).

Ils ne laissent pas de traces : les tests du schéma tournent dans une transaction annulée, et
les autres suppriment les comptes, services et incidents de test qu'ils créent.

Recette TP1-08 (connexion acceptée, refusée, persistance après redémarrage), après le seed :

```bash
./scripts/recette-tp1-08.sh
```

Le script **redémarre les conteneurs** (`docker compose down` puis `up -d`, sans `-v`) et
demande confirmation avant. Rapport et captures : [docs/tests/recette-tp1-08.md](docs/tests/recette-tp1-08.md).

## Commandes utiles

```bash
docker compose up -d                    # lancer en arrière-plan
docker compose logs -f backend          # logs de l'API
docker compose down                     # arrêter
docker compose down -v                  # arrêter ET SUPPRIMER LA BASE (données perdues)
docker compose exec backend npx nest g resource users   # générer un module
docker compose exec db psql -U cloudguard cloudguard    # console SQL
```

Ajouter une dépendance :

```bash
docker compose exec backend npm install <paquet>
docker compose up -d --build -V backend
```

`-V` recrée le volume de `node_modules` à partir de la nouvelle image : sans lui, Docker garde
l'ancien et la dépendance disparaît au prochain `docker compose down`. Même commande après avoir
récupéré une branche qui modifie `package.json` (si l'API affiche `Cannot find module ...`).

Toujours committer le `package-lock.json`.

## Variables d'environnement

Elles sont dans `.env` (**non versionné**), copié depuis `.env.example`. Le mot de passe
de la base et `JWT_SECRET` n'ont **pas de valeur par défaut** : l'API et Docker refusent de
démarrer sans.

| Variable         | Rôle                                         |
|------------------|----------------------------------------------|
| `DB_USER`        | utilisateur PostgreSQL                       |
| `DB_PASSWORD`    | mot de passe PostgreSQL (**secret**)         |
| `DB_NAME`        | nom de la base                               |
| `DB_PORT`        | port PostgreSQL exposé sur la machine        |
| `DB_SYNCHRONIZE` | `true` en dev : tables créées depuis les entités |
| `SEED_PASSWORD`  | mot de passe des comptes de test (dev, voir plus haut) |
| `BACKEND_PORT`   | port de l'API sur la machine                 |
| `CORS_ORIGIN`    | URL du frontend autorisée par CORS           |
| `JWT_SECRET`     | clé de signature des sessions, 32 caractères min. (**secret**, `openssl rand -base64 48`) |
| `JWT_EXPIRES_IN` | durée d'une session en secondes (défaut 3600)  |
| `COOKIE_SECURE`  | `true` en production : cookie envoyé en HTTPS uniquement |

## Documentation

- **Architecture et cas d'utilisation** (schéma frontend → API → base, acteurs, droits par
  rôle) : [docs/architecture/architecture-cas-utilisation.md](docs/architecture/architecture-cas-utilisation.md)
- **Modèle de données** (MCD, MLD, règles de gestion, dictionnaire de données) :
  [docs/database/mcd-mld.md](docs/database/mcd-mld.md). Toute modification du schéma
  doit mettre ce document à jour dans la même Pull Request.

## Production

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build -d
```

Image multi-étapes, utilisateur non-root, base non exposée, `DB_SYNCHRONIZE=false`
(utiliser des migrations).

## Contribuer

Voir [CONTRIBUTING.md](CONTRIBUTING.md) : branches `feature/*`, Pull Request obligatoire
vers `main`, convention de commits (`feat:`, `fix:`, `docs:`...).
