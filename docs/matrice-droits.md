# Matrice des droits — CloudGuard (TP2-01)

## 1. Rôles

| Rôle | Mission métier |
|---|---|
| **ADMIN** | Gère les affectations et pilote l'ensemble des incidents. |
| **TECHNICIAN** | Traite les incidents qui lui sont attribués. |
| **SUPERVISOR** | Consulte les incidents et les indicateurs (lecture seule). |

## 2. Matrice

| Action | Route API | ADMIN | TECHNICIAN | SUPERVISOR |
|---|---|:---:|:---:|:---:|
| Se connecter | `POST /api/auth/login` | ✅ | ✅ | ✅ |
| Consulter son profil et son rôle | `GET /api/auth/me` | ✅ | ✅ | ✅ |
| Lister les services | `GET /api/services` | ✅ | ✅ | ✅ |
| Lister / filtrer les incidents | `GET /api/incidents` | ✅ | ✅ | ✅ |
| Afficher la fiche d'un incident | `GET /api/incidents/{id}` | ✅ | ✅ | ✅ |
| Lire l'historique d'un incident | `GET /api/incidents/{id}/history` | ✅ | ✅ | ✅ |
| Créer un incident | `POST /api/incidents` | ✅ | ✅ | ❌ |
| Affecter / réaffecter un incident | `PATCH /api/incidents/{id}` (`assigned_to`) | ✅ | ❌ | ❌ |
| Changer le statut | `PATCH /api/incidents/{id}` (`statut`) | ✅ | ✅ *si l'incident lui est affecté* | ❌ |
| Changer la priorité | `PATCH /api/incidents/{id}` (`priorite`) | ✅ | ❌ | ❌ |
| Consulter les indicateurs | `GET /api/stats` | ✅ | ❌ | ✅ |
| État de l'API | `GET /health` | public | public | public |


## 3. Règles de gestion

1. **Authentification obligatoire** : toutes les routes `/api/...` exigent un jeton valide, sinon **401**. Seules `/health` et `/api/auth/login` sont publiques.
2. **Propriété de l'incident** : un TECHNICIAN ne modifie que les incidents dont `assigned_to` est son identifiant. Sinon : **403**.
3. **Champs réservés** : un TECHNICIAN qui envoie `priorite` ou `assigned_to` dans un `PATCH` reçoit **403**, même sur son propre incident.
4. **Cycle de vie du statut** : `OPEN → IN_PROGRESS → RESOLVED`, sans saut ni retour arrière. Transition invalide : **400/422**.
5. **Historisation** : toute modification autorisée (statut, priorité, affectation) crée une ligne dans `incident_history` (auteur, action, valeurs avant/après, date).
6. **Contrôle côté serveur** : les droits sont vérifiés par l'API ; masquer un bouton dans l'interface ne protège rien.

## 4. Codes de réponse

| Code | Signification | Exemple |
|---|---|---|
| **200** | Opération autorisée et réussie | Un technicien passe son incident à IN_PROGRESS |
| **400 / 422** | Requête invalide | Transition OPEN → RESOLVED, statut inconnu |
| **401** | Non authentifié | Appel sans jeton, jeton expiré |
| **403** | Authentifié mais non autorisé | Superviseur qui tente un `PATCH` ; technicien sur l'incident d'un autre |
| **404** | Ressource introuvable | Incident inexistant |

## 5. Justification des choix

- **Moindre privilège** : chaque rôle ne dispose que des droits nécessaires à sa mission. Le SUPERVISOR est strictement en lecture, ce qui limite l'impact d'un compte compromis.
- **Séparation des tâches** : seul l'ADMIN affecte les incidents et fixe les priorités, ce qui répond à la défaillance observée par AtlasOps (« aucun responsable n'est clairement désigné »).
- **Traçabilité** : chaque changement est horodaté et rattaché à un utilisateur, ce qui répond à l'audit interne sur le manque de traçabilité.
- **Lecture ouverte** : un technicien consulte tous les incidents pour repérer les doublons et l'état des services ; seule la modification est restreinte.
- **Création ouverte à ADMIN et TECHNICIAN** : une anomalie peut être déclarée sans attendre un administrateur.
- **Statistiques pour ADMIN et SUPERVISOR** : les indicateurs sont un outil de pilotage.

## 6. Tests de validation

| # | Scénario | Résultat attendu |
|---|---|---|
| 1 | `PATCH` sans jeton | 401 |
| 2 | SUPERVISOR : `PATCH` sur un incident | 403 |
| 3 | SUPERVISOR : `POST /api/incidents` | 403 |
| 4 | TECHNICIAN : changer le statut de **son** incident | 200 |
| 5 | TECHNICIAN : changer le statut de l'incident d'**un autre** | 403 |
| 6 | TECHNICIAN : changer l'affectation | 403 |
| 7 | TECHNICIAN : changer la priorité | 403 |
| 8 | ADMIN : affecter un incident à un technicien | 200 |
| 9 | ADMIN : transition OPEN → RESOLVED | refusée (400/422) |
| 10 | TECHNICIAN : `GET /api/stats` | 403 |

## 7. Liens avec le reste du projet

- **TP2-02** (PATCH) : règles 2, 3 et 4.
- **TP2-03** (historique) : règle 5.
- **TP2-04** (indicateurs) : ligne `GET /api/stats`.
- **Cas d'utilisation et rapport 3.5** : reprennent cette matrice.
