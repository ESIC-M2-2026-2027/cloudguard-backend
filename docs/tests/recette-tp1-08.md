# Recette TP1-08 · Connexion acceptée, refusée et persistance

Carte Trello : https://trello.com/c/jTYEYN0w · Prérequis : TP1-07 (authentification).

## Environnement

| Élément  | Valeur |
|----------|--------|
| Lancement | local, `docker compose up -d` (PostgreSQL 17 + API NestJS) |
| API      | `http://localhost:4000/api` |
| Frontend | `http://localhost:3000` (dépôt `cloudguard-frontend`) |
| Données  | seed (`npm run seed`) : 3 comptes de test, 5 services, données synthétiques |
| Compte utilisé | `admin@cloudguard.test`, mot de passe = `SEED_PASSWORD` du `.env` (jamais affiché sur les captures) |

## Comment rejouer la recette

```bash
./scripts/recette-tp1-08.sh       # demande confirmation avant de redémarrer les conteneurs
./scripts/recette-tp1-08.sh -y    # sans confirmation
```

Le script vérifie les trois cas avec `curl` et affiche un résultat OK / ÉCHEC par vérification.
Le test automatisé `test/persistance.e2e-spec.ts` (lancé par `npm run test:e2e`) vérifie en plus
que les données et la session survivent à un arrêt complet de l'API.

## Cas 1 · Connexion avec un compte valide → acceptée

| Étape | Attendu | Obtenu |
|-------|---------|--------|
| `POST /api/auth/login` avec email et bon mot de passe | 200, profil `{ id, nom, prenom, email, role }` | ✅ 200, rôle `ADMIN` |
| Cookie de session | `cloudguard_session`, `HttpOnly`, `SameSite=Lax` | ✅ reçu |
| `GET /api/auth/me` avec le cookie | 200, même profil | ✅ 200 |
| Navigateur : `/login` puis connexion | redirection vers l'accueil, carte « Mon profil » | ✅ |

📸 Captures : formulaire rempli (mot de passe masqué), page d'accueil avec « Mon profil »,
Postman `POST /auth/login` en 200 avec l'onglet Cookies.

## Cas 2 · Mauvais mot de passe → refusée

| Étape | Attendu | Obtenu |
|-------|---------|--------|
| `POST /api/auth/login` avec un mauvais mot de passe | 401 | ✅ 401 |
| Message | générique : « Email ou mot de passe incorrect » (ne dit pas lequel est faux) | ✅ |
| Cookie de session | aucun | ✅ aucun |
| `GET /api/auth/me` sans session | 401 | ✅ 401 |
| Navigateur | message d'erreur sous le formulaire, on reste sur `/login` | ✅ |

Cas voisins, couverts par `test/auth.e2e-spec.ts` : email inconnu → même 401 et même message ;
champ manquant → 400 « Email et mot de passe obligatoires ».

📸 Captures : message d'erreur dans le navigateur, Postman en 401.

## Cas 3 · Redémarrage de l'application → données toujours là

| Étape | Attendu | Obtenu |
|-------|---------|--------|
| Compter les données avant | — | 3 comptes, 5 services |
| `docker compose down` puis `docker compose up -d` (**sans `-v`**) | l'API redémarre | ✅ |
| Compter les données après | identiques | ✅ 3 comptes, 5 services |
| Session ouverte avant le redémarrage | toujours valide (jeton signé par `JWT_SECRET`, rien en mémoire) | ✅ `/auth/me` en 200 |
| Nouvelle connexion | 200 | ✅ 200 |
| Navigateur : reconnexion après le redémarrage | « Mon profil » affiché, « En ligne depuis » remis à zéro | ✅ (260 s) |

Pourquoi ça tient : PostgreSQL écrit dans le volume Docker nommé `pgdata`, qui n'est pas
supprimé par `docker compose down`. **`docker compose down -v` supprime ce volume et donc la
base** : ne l'utiliser que pour repartir de zéro.

📸 Captures : terminal avec `down` / `up`, puis reconnexion réussie (ou sortie du script).

## Résultat

Exécution du 2026-12-17 à 12:36 : **12 vérifications sur 12 OK**, et les contrôles dans le
navigateur sont conformes. Le `docker compose down` supprime les deux conteneurs (API **et**
PostgreSQL) : seules les données du volume `pgdata` survivent, et elles sont intactes.

```
Cas 1 · Connexion avec un compte valide (admin@cloudguard.test)
  ✅ POST /auth/login (200)
  ✅ cookie de session reçu
  ✅ profil renvoyé (rôle ADMIN)
  ✅ GET /auth/me avec le cookie (200)
Cas 2 · Mauvais mot de passe
  ✅ POST /auth/login (401)
  ✅ message générique (ne dit pas lequel est faux)
  ✅ aucun cookie posé
  ✅ GET /auth/me sans session (401)
Cas 3 · Redémarrage de l'application (docker compose down puis up, sans -v)
  avant : 3 comptes, 5 services
  après : 3 comptes, 5 services
  ✅ comptes toujours en base (3)
  ✅ services toujours en base (5)
  ✅ session d'avant le redémarrage toujours valide (/auth/me) (200)
  ✅ nouvelle connexion après redémarrage (200)
RÉSULTAT : 12 vérifications OK, 0 échec ✅
```

## Captures

Rangées dans Google Drive : CloudGuard/TP1. Aucune ne montre le vrai mot de passe.

| N° | Cas | Contenu |
|----|-----|---------|
| 1-1 | 1 | Formulaire `/login` rempli, mot de passe masqué |
| 1-2 | 1 | Accueil après connexion : « Mon profil » (Alice Admin, Administrateur), API en ligne |
| 1-3 | 1 | Postman `POST /auth/login` → 200 + profil |
| 1-4 | 1 | Postman, onglet Cookies : `cloudguard_session`, HttpOnly |
| 2-1 | 2 | Navigateur : « Email ou mot de passe incorrect » |
| 2-2 | 2 | Postman `POST /auth/login` avec `faux123` → 401 + message générique |
| 3-1 | 3 | Terminal : `./scripts/recette-tp1-08.sh`, down / up, 12/12 OK |
| 3-2 | 3 | Navigateur : reconnexion après redémarrage, « En ligne depuis 260 s » |

## Anomalie trouvée pendant la recette

Au premier essai du cas 3, l'API ne redémarrait plus : `Cannot find module '@nestjs/jwt'`.

- **Cause** : les dépendances de TP1-07 avaient été installées dans le conteneur en marche,
  sans reconstruire l'image. `docker compose down` supprime le volume anonyme
  `/app/node_modules`, recréé ensuite depuis l'**ancienne** image.
  Et `up --build` seul ne suffit pas : Docker Compose réutilise l'ancien volume anonyme.
- **Correction** : `docker compose up -d --build -V backend` (`-V` = recréer les volumes
  anonymes). Le README est corrigé en conséquence.
- **Pour l'équipe** : après avoir récupéré une branche qui ajoute des dépendances
  (c'est le cas de TP1-07), lancer cette même commande.
- **Les données n'ont pas été touchées** : la base est dans le volume nommé `pgdata`.

