# cloudguard-backend

API du projet **CloudGuard** : NestJS (TypeScript) + PostgreSQL 17, le tout dans Docker.

> Le frontend est dans le dépôt [`cloudguard-frontend`](../cloudguard-frontend).

| Service    | URL locale                          |
|------------|-------------------------------------|
| API        | http://localhost:4000/api           |
| Santé      | http://localhost:4000/api/health    |
| PostgreSQL | localhost:5432                      |

## Prérequis

**Docker Desktop** et **git**. Pas besoin d'installer Node ni Postgres.

## Démarrer (développement)

```bash
git clone <url-du-depot>
cd cloudguard-backend
cp .env.example .env     # puis choisir un DB_PASSWORD dans .env
docker compose up --build
```

Vérifier : http://localhost:4000/api/health → `{"status":"ok","database":"up"}`

Le code est monté dans le conteneur : toute modification dans `src/` est rechargée
automatiquement.

## Commandes utiles

```bash
docker compose up -d                    # lancer en arrière-plan
docker compose logs -f backend          # logs de l'API
docker compose down                     # arrêter
docker compose down -v                  # arrêter ET supprimer la base
docker compose exec backend npm test    # tests unitaires
docker compose exec backend npx nest g resource users   # générer un module
docker compose exec db psql -U cloudguard cloudguard    # console SQL
```

Ajouter une dépendance :

```bash
docker compose exec backend npm install <paquet>
docker compose up --build -d backend
```

Toujours committer le `package-lock.json`.

## Variables d'environnement

Elles sont dans `.env` (**non versionné**), copié depuis `.env.example`. Le mot de passe
de la base n'a **pas de valeur par défaut** : l'API et Docker refusent de démarrer sans.

| Variable         | Rôle                                         |
|------------------|----------------------------------------------|
| `DB_USER`        | utilisateur PostgreSQL                       |
| `DB_PASSWORD`    | mot de passe PostgreSQL (**secret**)         |
| `DB_NAME`        | nom de la base                               |
| `DB_PORT`        | port PostgreSQL exposé sur la machine        |
| `DB_SYNCHRONIZE` | `true` en dev : tables créées depuis les entités |
| `BACKEND_PORT`   | port de l'API sur la machine                 |
| `CORS_ORIGIN`    | URL du frontend autorisée par CORS           |

## Production

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build -d
```

Image multi-étapes, utilisateur non-root, base non exposée, `DB_SYNCHRONIZE=false`
(utiliser des migrations).

## Contribuer

Voir [CONTRIBUTING.md](CONTRIBUTING.md) : branches `feature/*`, Pull Request obligatoire
vers `main`, convention de commits (`feat:`, `fix:`, `docs:`...).
