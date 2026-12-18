#!/usr/bin/env bash
# Recette TP1-08 : connexion acceptée, connexion refusée, persistance après redémarrage.
#
# Usage (depuis la racine du dépôt, conteneurs lancés et seed fait) :
#   ./scripts/recette-tp1-08.sh        # demande confirmation avant de redémarrer les conteneurs
#   ./scripts/recette-tp1-08.sh -y     # sans confirmation
#
# Le cas 3 fait `docker compose down` puis `up -d` (SANS -v : le volume de la base est gardé).
# Prérequis : docker, curl, et SEED_PASSWORD rempli dans .env.
set -euo pipefail

cd "$(dirname "$0")/.."

API_URL="${API_URL:-http://localhost:${BACKEND_PORT:-4000}/api}"
EMAIL="admin@cloudguard.test"
COOKIE_NAME="cloudguard_session"
WAIT_SECONDS=120

ASSUME_YES=false
[[ "${1:-}" == "-y" ]] && ASSUME_YES=true

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
JAR="$TMP/cookies.txt"

ok=0
ko=0
pass() { echo "  ✅ $1"; ok=$((ok + 1)); }
fail() { echo "  ❌ $1"; ko=$((ko + 1)); }
check() { if [[ "$2" == "$3" ]]; then pass "$1 ($2)"; else fail "$1 : attendu $3, obtenu $2"; fi; }

# --- Préparation --------------------------------------------------------------------
[[ -f .env ]] || { echo "Fichier .env absent (cp .env.example .env)."; exit 1; }
PASSWORD="$(grep -E '^SEED_PASSWORD=' .env | cut -d= -f2- || true)"
[[ -n "$PASSWORD" ]] || { echo "SEED_PASSWORD vide dans .env : le remplir puis lancer le seed."; exit 1; }

wait_api() {
  local i
  for ((i = 0; i < WAIT_SECONDS; i++)); do
    [[ "$(curl -s -o /dev/null -w '%{http_code}' "$API_URL/health")" == "200" ]] && return 0
    sleep 1
  done
  echo "L'API ne répond pas sur $API_URL/health après ${WAIT_SECONDS}s."
  exit 1
}

# $1 = mot de passe, $2 = fichier de réponse. Affiche le code HTTP. Cookies dans $JAR.
login() {
  curl -s -o "$2" -w '%{http_code}' -c "$JAR" \
    -H 'Content-Type: application/json' \
    -d "{\"email\":\"$EMAIL\",\"password\":\"$1\"}" \
    "$API_URL/auth/login"
}

me() { curl -s -o "$TMP/me.json" -w '%{http_code}' -b "$JAR" "$API_URL/auth/me"; }

sql() { docker compose exec -T db sh -c 'psql -tA -U "$POSTGRES_USER" "$POSTGRES_DB" -c "$1"' _ "$1"; }

echo "Recette TP1-08 — $(date '+%Y-%m-%d %H:%M:%S') — API : $API_URL"
wait_api

# --- Cas 1 : connexion acceptée ------------------------------------------------------
echo
echo "Cas 1 · Connexion avec un compte valide ($EMAIL)"
check "POST /auth/login" "$(login "$PASSWORD" "$TMP/login.json")" 200
if grep -q "$COOKIE_NAME" "$JAR"; then pass "cookie de session reçu"; else fail "cookie de session absent"; fi
if grep -q '"role":"ADMIN"' "$TMP/login.json"; then pass "profil renvoyé (rôle ADMIN)"; else fail "profil absent de la réponse"; fi
check "GET /auth/me avec le cookie" "$(me)" 200
cp "$JAR" "$TMP/session-avant-redemarrage.txt"

# --- Cas 2 : connexion refusée -------------------------------------------------------
echo
echo "Cas 2 · Mauvais mot de passe"
rm -f "$JAR"
check "POST /auth/login" "$(login "mauvais-mot-de-passe" "$TMP/refus.json")" 401
if grep -q 'Email ou mot de passe incorrect' "$TMP/refus.json"; then
  pass "message générique (ne dit pas lequel est faux)"
else
  fail "message inattendu : $(cat "$TMP/refus.json")"
fi
if [[ -f "$JAR" ]] && grep -q "$COOKIE_NAME" "$JAR"; then fail "un cookie a été posé"; else pass "aucun cookie posé"; fi
check "GET /auth/me sans session" "$(me)" 401

# --- Cas 3 : persistance après redémarrage ------------------------------------------
echo
echo "Cas 3 · Redémarrage de l'application (docker compose down puis up, sans -v)"
COMPTES_AVANT="$(sql 'SELECT count(*) FROM utilisateur')"
SERVICES_AVANT="$(sql 'SELECT count(*) FROM service')"
echo "  avant : $COMPTES_AVANT comptes, $SERVICES_AVANT services"

if ! $ASSUME_YES; then
  read -r -p "  Redémarrer les conteneurs du backend maintenant ? [o/N] " reponse
  [[ "$reponse" =~ ^[oOyY]$ ]] || { echo "  Cas 3 annulé."; exit 1; }
fi

docker compose down
docker compose up -d
wait_api

COMPTES_APRES="$(sql 'SELECT count(*) FROM utilisateur')"
SERVICES_APRES="$(sql 'SELECT count(*) FROM service')"
echo "  après : $COMPTES_APRES comptes, $SERVICES_APRES services"
check "comptes toujours en base" "$COMPTES_APRES" "$COMPTES_AVANT"
check "services toujours en base" "$SERVICES_APRES" "$SERVICES_AVANT"

cp "$TMP/session-avant-redemarrage.txt" "$JAR"
check "session d'avant le redémarrage toujours valide (/auth/me)" "$(me)" 200
rm -f "$JAR"
check "nouvelle connexion après redémarrage" "$(login "$PASSWORD" "$TMP/login2.json")" 200

# --- Résumé -----------------------------------------------------------------------------
echo
if ((ko == 0)); then
  echo "RÉSULTAT : ${ok} vérifications OK, 0 échec ✅"
else
  echo "RÉSULTAT : ${ok} OK, ${ko} ÉCHEC(S) ❌"
  exit 1
fi
