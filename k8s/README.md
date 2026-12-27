# Manifestes Kubernetes du backend

Cluster K3s, namespace `cloudguard`. Le Pod tourne sur le nœud `role=backend` (VM BACK) et utilise
PostgreSQL, qui reste dans Docker sur cette VM (`10.10.1.2:5432`).

| Fichier | Contenu |
|---------|---------|
| `configmap.yml` | configuration non secrète |
| `service.yml` | adresse interne `http://cloudguard-backend:8080` |
| `deployment.yml` | Pod : migrations (initContainer), puis API |

## Prérequis dans le cluster

- Namespace `cloudguard`, et label `role=backend` sur le nœud BACK.
- Secret `cloudguard-backend` : clés `DB_USER`, `DB_PASSWORD`, `JWT_SECRET` (32 caractères minimum).
- Secret `registry-backend` (type `docker-registry`, `ghcr.io`), créé par la CI.
- Port 5432 de BACK joignable depuis les Pods (`10.42.0.0/16`, réseau par défaut de K3s), jamais depuis
  Internet.

## Déployer

`IMAGE_BACKEND`, `VERSION_BACKEND` et `EMPREINTE_CONFIGMAP` sont remplacés par la CI. À la main :

```bash
kubectl apply -f k8s/configmap.yml -f k8s/service.yml
sed -e "s#IMAGE_BACKEND#ghcr.io/esic-m2-2026-2027/cloudguard-backend:<sha>#" -e "s#VERSION_BACKEND#<sha>#" \
  -e "s#EMPREINTE_CONFIGMAP#$(sha256sum k8s/configmap.yml | cut -d ' ' -f 1)#" \
  k8s/deployment.yml | kubectl apply -f -
kubectl -n cloudguard rollout status deployment/cloudguard-backend
```

Un Pod ne relit pas sa ConfigMap. Avec ces commandes, l'empreinte de `configmap.yml` change en même temps
que lui, ce qui remplace le Pod. Après une modification directe dans le cluster, le faire à la main :
`kubectl -n cloudguard rollout restart deployment/cloudguard-backend`.

En cas de problème :

```bash
kubectl -n cloudguard get pods
kubectl -n cloudguard logs deployment/cloudguard-backend -c migrations
kubectl -n cloudguard logs deployment/cloudguard-backend -c backend
```

## Sondes

- **readiness**, `/api/health` : teste aussi la base. En échec, le Pod ne reçoit plus de trafic, sans redémarrer.
- **liveness**, `/api` : teste seulement l'API. En échec, le Pod est redémarré, ce qui ne servirait à rien si seule la base est en panne.

## Correspondance avec la carte

La carte reprend les variables de la référence Spring Boot. Le backend ne lit que celles de la
deuxième colonne.

| Carte | Ce projet | Remarque |
|-------|-----------|----------|
| `SERVER_ADDRESS` | aucune | l'API écoute toujours sur `0.0.0.0` (`src/main.ts`) |
| `SERVER_PORT` | `PORT` | `8080` dans le cluster, `4000` par défaut dans l'image |
| `APP_ENV` | `NODE_ENV` | `production`, déjà fixé dans l'image |
| `JWT_TTL_MINUTES` | `JWT_EXPIRES_IN` | en **secondes** : 60 minutes = `3600` |
| `CORS_ORIGINS` | `CORS_ORIGIN` | une seule origine, sans `/` final |
| `SEED_DEMO` | aucune | le seed se lance à la main et refuse `NODE_ENV=production` |
| `JAVA_TOOL_OPTIONS` | aucune | propre à Java |

## Choix de sécurité

- `runAsUser: 1000` : l'image déclare l'utilisateur `node` par son nom. Avec `runAsNonRoot`, Kubernetes
  exige un identifiant numérique, sinon le conteneur ne démarre pas.
- `readOnlyRootFilesystem: true` : seul `/tmp` est accessible en écriture (`emptyDir`).
- npm est retiré de l'image (il embarque des paquets vulnérables) : les migrations appellent directement la
  CLI de TypeORM avec `node`.
