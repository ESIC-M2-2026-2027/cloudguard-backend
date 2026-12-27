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
de l'API en dev. Pour ajouter des services, comptes et incidents fictifs, remplir `SEED_PASSWORD`
dans `.env`, relancer `docker compose up -d`, puis :

```bash
docker compose exec backend npm run seed
```

Avec les images de production (démo sur la VM), créer d'abord les tables avec les
[migrations](#migrations-de-la-base), puis lancer le seed dans un conteneur ponctuel :

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm \
  -e NODE_ENV=development backend node dist/database/seed.js
```

Le `-e` ne vaut que pour ce conteneur : le seed refuse de tourner avec `NODE_ENV=production`.

| Rôle         | Email                        |
|--------------|------------------------------|
| `ADMIN`      | `admin@cloudguard.test`       |
| `TECHNICIAN` | `technicien@cloudguard.test`  |
| `TECHNICIAN` | `technicien2@cloudguard.test` |
| `SUPERVISOR` | `superviseur@cloudguard.test` |

Six autres comptes (1 `ADMIN`, 4 `TECHNICIAN`, 1 `SUPERVISOR`) servent à répartir les
incidents. Tous ont le mot de passe `SEED_PASSWORD`, haché en base avec bcrypt. Le script
est relançable sans créer de doublon et refuse de tourner en production.

### Jeu de données synthétiques (TP2-05)

Toutes les données sont inventées : aucune personne, entreprise ou adresse réelle.

| Donnée | Quantité | Détail |
|--------|---------:|--------|
| Services | 8 | liste fixe (`src/database/seed-data.ts`) |
| Utilisateurs | 10 | 2 `ADMIN`, 6 `TECHNICIAN`, 2 `SUPERVISOR` |
| Incidents | 120 | du 22/09/2026 au 17/12/2026 |
| Lignes d'historique | 467 | création, affectations, changements de priorité et de statut |

| Incidents | `OPEN` | `IN_PROGRESS` | `RESOLVED` | Total |
|-----------|-------:|--------------:|-----------:|------:|
| `CRITICAL` | 1 | 2 | 14 | 17 |
| `HIGH` | 0 | 1 | 25 | 26 |
| `MEDIUM` | 6 | 6 | 34 | 46 |
| `LOW` | 4 | 1 | 26 | 31 |
| **Total** | 11 | 10 | 99 | 120 |

**Reproductible.** `src/database/jeu-synthetique.ts` utilise une graine fixe (`GRAINE = 2026`)
et une date de référence fixe (`DATE_REFERENCE`, 18/12/2026) : chaque lancement donne exactement
les mêmes incidents, sur toutes les machines. Seuls les identifiants changent. Modifier ces
constantes donne un autre jeu ; les tableaux ci-dessus sont alors à mettre à jour.

**Réaliste.** La priorité dépend du problème, et les délais dépendent de la priorité (un incident
critique est résolu en quelques heures, un incident mineur en plusieurs jours). Les créations ont
surtout lieu en semaine et en journée. Chaque incident suit les règles de l'API : déclaré par un
`ADMIN` ou un `TECHNICIAN`, affecté par un `ADMIN`, traité par le technicien affecté. Ces
proportions sont des hypothèses, pas des mesures réelles.

**Relancer le seed remet le jeu à zéro** : les incidents dont la description finit par un repère
`[SYN-0001]` sont supprimés puis recréés, avec leurs modifications. Les incidents saisis dans
l'application ne sont pas touchés.

**Contrôle qualité.** Le seed vérifie le jeu avant de l'insérer et n'insère rien s'il
trouve une anomalie. Pour contrôler à tout moment le contenu réel de la base (lecture seule) :

```bash
docker compose exec backend npm run seed:check
```

| Contrôle | Règle |
|----------|-------|
| Doublons | nom de service et email uniques ; pas deux incidents de même titre, service et jour |
| Valeurs autorisées | rôle, priorité et statut dans les listes du [modèle de données](docs/database/mcd-mld.md) |
| Dates | `date_resolution` ≥ `date_creation`, présente seulement si `RESOLVED` ; aucune date future |
| Rôles | déclarant `ADMIN` ou `TECHNICIAN` ; incident affecté à un `TECHNICIAN`, obligatoire dès `IN_PROGRESS` |
| Historique | commence par `CREATION`, dans l'ordre, sans saut de statut, et mène au statut actuel |

La commande affiche la répartition et les anomalies, et échoue (code 1) s'il y en a.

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

### Correspondance avec l'énoncé (connexion à la base)

L'énoncé du TP utilise les variables de la référence Spring Boot de l'enseignant. Ce projet garde
les siennes : l'adresse de la base est découpée en trois variables au lieu d'une URL.

| Énoncé (Spring Boot) | Ce projet | Valeur par défaut dans le code |
|----------------------|-----------|--------------------------------|
| `DATABASE_URL` (partie hôte) | `DB_HOST` | `localhost` |
| `DATABASE_URL` (partie port) | `DB_PORT` | `5432` |
| `DATABASE_URL` (partie base) | `DB_NAME` | `cloudguard` |
| `DATABASE_USERNAME`  | `DB_USER` | `cloudguard` |
| `DATABASE_PASSWORD`  | `DB_PASSWORD` | aucune : obligatoire (**secret**) |

Exemple : `jdbc:postgresql://db:5432/cloudguard` devient `DB_HOST=db`, `DB_PORT=5432` et
`DB_NAME=cloudguard`. Avec Docker Compose, `DB_HOST` est fixée à `db`.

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

Image multi-étapes, utilisateur non-root, base non exposée, `DB_SYNCHRONIZE=false` : les tables
viennent des [migrations](#migrations-de-la-base), à lancer avant de démarrer une nouvelle version.

**Ports** : l'API écoute sur **4000** (`PORT`) ; l'énoncé du TP3 cite 8080, le port de Spring Boot
(référence de l'enseignant). De même, le frontend écoute sur 3000 et non 5173 (Vite).

Construire et lancer l'image seule (`.env` complété par `DB_HOST`, l'adresse de PostgreSQL vue du
conteneur) :

```bash
docker build --platform linux/amd64 -t cloudguard-backend .
docker run --rm -p 4000:4000 --env-file .env -e DB_HOST=<hôte> cloudguard-backend
```

## Migrations de la base

En production, le schéma ne change que par les migrations de `src/database/migrations`. En
développement, `DB_SYNCHRONIZE=true` continue de créer les tables automatiquement.

| Commande | Effet |
|----------|-------|
| `npm run migration:run` | applique les migrations en attente (sans effet s'il n'y en a pas) |
| `npm run migration:show` | liste les migrations, `[X]` = appliquée |
| `npm run migration:baseline` | **une seule fois**, sur une base créée par `DB_SYNCHRONIZE` : marque les migrations comme appliquées, sans toucher aux tables |
| `npm run migration:generate -- Nom` | crée une migration à partir des entités modifiées (développement) |

L'image de production ne contient pas npm, qui embarque des paquets vulnérables : les commandes `npm run`
ci-dessus n'y marchent pas, il faut appeler `node` directement (`<réseau>` : réseau Docker de la base ; `.env` contient les `DB_*`) :

```bash
docker run --rm --network <réseau> --env-file .env -e DB_HOST=<hôte> -e DB_PORT=5432 \
  cloudguard-backend node node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
```

Avec Docker Compose :

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm backend \
  node node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
```

### Base existante, créée par `DB_SYNCHRONIZE`

Ses tables existent déjà : `migration:run` échouerait (`relation "service" already exists`), sans
toucher aux données. Faire une sauvegarde (`pg_dump`), puis lancer **une fois** la baseline. Avec
l'image de production :

```bash
docker run --rm --network <réseau> --env-file .env -e DB_HOST=<hôte> -e DB_PORT=5432 cloudguard-backend sh -c \
  "node node_modules/typeorm/cli.js migration:generate baseline --check -d dist/database/data-source.js \
  && node node_modules/typeorm/cli.js migration:run --fake -d dist/database/data-source.js"
```

Elle compare d'abord la base aux entités ; si elle
trouve une différence, ou si la base est vide, elle s'arrête sans rien écrire. Sinon, elle remplit
seulement la table `migrations`. Ensuite, utiliser `migration:run` comme sur les autres bases.

### Créer une migration

1. Modifier l'entité (`src/database/entities`), et `docs/database/mcd-mld.md`.
2. Générer la migration, conteneurs de développement lancés :

   ```bash
   docker compose exec backend npm run migration:generate -- AjouterTelephone
   ```

3. **Relire le SQL généré.** Pour un changement de type ou de longueur, TypeORM écrit `DROP COLUMN`
   puis `ADD` : **les données de la colonne sont perdues**. Le remplacer par
   `ALTER TABLE … ALTER COLUMN … TYPE …`. Pour un renommage, utiliser `RENAME COLUMN`.
4. Committer la migration avec l'entité. `npm run test:e2e` échoue si une entité a changé sans
   migration. Ne jamais modifier une migration déjà appliquée : en créer une nouvelle.

## Contribuer

**Branches** : créées depuis `develop`, une par sujet.

| Préfixe | Usage |
|---------|-------|
| `feature/<sujet>` | nouvelle fonctionnalité |
| `fix/<sujet>` | correction de bug |
| `chore/<sujet>` | outillage, dépendances, configuration, documentation |

**Commits et titres de PR** : [Conventional Commits](https://www.conventionalcommits.org/fr/v1.0.0/),
avec `feat:`, `fix:`, `chore:`, `docs:`, `test:` ou `ci:`. Exemple : `fix(api): corriger le tri`.

**Flux** :

1. `feature/<sujet>` → PR vers `develop`.
2. `develop` → PR vers `main`. **La fusion dans `main` déclenche le déploiement** sur le
   cluster K3s (`.github/workflows/cicd.yml`, manifestes dans [k8s/](k8s/README.md)).

**Relecture** : au moins une personne autre que l'auteur relit chaque PR, idéalement d'une autre
spécialité (backend, frontend, infrastructure).

Détails et règles de sécurité : [CONTRIBUTING.md](CONTRIBUTING.md).

### Limites GitHub Free

Sur un dépôt privé, l'offre Free n'applique ni la protection de branche, ni les checks obligatoires,
ni les demandes de relecture automatiques de `CODEOWNERS`. GitHub n'empêche donc pas un push direct
sur `main`, ni la fusion d'une PR sans relecture. Ce qui compense :

- **Garde-fou du workflow** : après un push sur `main`, le déploiement n'a lieu que si le commit vient
  d'une PR fusionnée dans `main`. Il bloque le déploiement, pas le push, et ne vérifie pas que la PR a
  été relue. Un lancement manuel du workflow depuis `main` reste possible.
- **Relecture demandée à la main** : choisir un relecteur dans chaque PR et cocher la case du modèle.
  `.github/CODEOWNERS` indique qui solliciter ; il deviendra automatique si le dépôt passe en public ou
  à une offre payante.
