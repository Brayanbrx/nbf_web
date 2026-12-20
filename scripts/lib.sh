# Funciones comunes de los scripts del servidor. Se carga con «.»; no se ejecuta solo.
# shellcheck shell=bash

# Git Bash convierte /rutas en rutas de Windows: aquí todas son de dentro de los contenedores.
export MSYS_NO_PATHCONV=1

die() { echo "ERROR: $*" >&2; exit 1; }
step() { printf '\n==> %s\n' "$*"; }

# Nombre de proyecto y archivos de Compose de cada entorno. Nunca se adivina: hay que escribirlo.
select_environment() {
  ENVIRONMENT="$1"
  case "$ENVIRONMENT" in
    prod) COMPOSE=(docker compose -p saludplena-prod -f compose.yaml -f compose.prod.yaml) ;;
    staging) COMPOSE=(docker compose -p saludplena-staging -f compose.yaml -f compose.prod.yaml -f compose.staging.yaml) ;;
    dev) COMPOSE=(docker compose -p saludplena-dev -f compose.yaml -f compose.dev.yaml) ;;
    test) COMPOSE=(docker compose -p saludplena-test -f compose.yaml -f compose.test.yaml) ;;
    # Simulacros: proyectos de usar y tirar. DRILL_SOURCE dice de qué entorno salen los datos y las imágenes.
    drill) COMPOSE=(docker compose -p saludplena-drill -f compose.yaml -f "compose.${DRILL_SOURCE:-dev}.yaml" -f compose.drill.yaml) ;;
    rehearsal) COMPOSE=(docker compose -p saludplena-rehearsal -f compose.yaml -f compose.prod.yaml -f compose.rehearsal.yaml) ;;
    *) die "Indica el entorno: prod, staging o dev." ;;
  esac
  # Versión desplegada: imágenes fijadas por digest (scripts/deploy.sh).
  RELEASE_FILE="release-$ENVIRONMENT.yaml"
  [ ! -f "$RELEASE_FILE" ] || COMPOSE+=(-f "$RELEASE_FILE")
}
compose() { "${COMPOSE[@]}" "$@"; }
ops() { compose exec -T ops ops "$@" | tr -d '\r'; }

# Valor de .env sin ejecutar el archivo.
setting() {
  local value="${!1:-}"
  if [ -z "$value" ] && [ -f .env ]; then
    value="$(sed -n "s/^$1=//p" .env | tail -1 | tr -d '\r' | sed -E "s/^([\"'])(.*)\1$/\2/")"
  fi
  printf '%s' "$value"
}
