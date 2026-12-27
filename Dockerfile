# ---------- Base ----------
FROM node:24-alpine AS base
WORKDIR /app

# ---------- Dépendances ----------
FROM base AS deps
COPY package.json package-lock.json ./
# --ignore-scripts : un paquet compromis ne peut pas exécuter de code pendant l'installation. Aucune
# dépendance n'en a besoin ici ; si une future l'exige, ajouter seulement « npm rebuild <paquet> ».
RUN npm ci --ignore-scripts

# ---------- Dev (hot reload, utilisé par docker-compose) ----------
FROM deps AS dev
ENV NODE_ENV=development
COPY . .
EXPOSE 4000
CMD ["npm", "run", "start:dev"]

# ---------- Build ----------
FROM deps AS build
COPY . .
RUN npm run build && npm prune --omit=dev

# ---------- Prod ----------
FROM base AS prod
ENV NODE_ENV=production
ENV PORT=4000
# npm ne sert pas à l'exécution et embarque des paquets vulnérables (tar) : il est retiré de l'image.
# Migrations et seed se lancent directement avec node (voir le README).
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
  /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
USER node
EXPOSE 4000
CMD ["node", "dist/main.js"]
