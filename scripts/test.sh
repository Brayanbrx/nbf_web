#!/usr/bin/env bash
# Pruebas completas en contenedores (mismo flujo en local y en CI). Requiere solo Git y Docker.
#   1. Validación de Compose (dev, test, prod, staging)
#   2. Backend: unitarias + integración con PostgreSQL real
#   3. Frontend: unitarias + build de producción
#   4. Imágenes de ejecución reales levantadas con el gateway de producción
#   5. Comprobaciones de infraestructura (privilegios de la base, puertos)
#   6. E2E con Playwright (Chromium, Firefox, WebKit y móvil)
# Reportes en ./test-reports. El proyecto saludplena-test se detiene al final; su base vive en tmpfs.
set -euo pipefail
cd "$(dirname "$0")/.."

PROJECT="saludplena-test"
compose=(docker compose -p "$PROJECT" -f compose.yaml -f compose.test.yaml)
fail() { echo "ERROR: $*" >&2; exit 1; }
step() { printf '\n==> %s\n' "$*"; }

cleanup() {
  step "Deteniendo el proyecto $PROJECT (sin borrar volúmenes)"
  "${compose[@]}" --profile test down --remove-orphans >/dev/null 2>&1 || true
}
trap cleanup EXIT

./scripts/init-secrets.sh >/dev/null
mkdir -p test-reports

step "1/6 Validando Compose"
for combo in "compose.dev.yaml" "compose.test.yaml" "compose.prod.yaml" "compose.prod.yaml -f compose.staging.yaml"; do
  # shellcheck disable=SC2086
  SITE_DOMAIN=ejemplo.invalid ACME_EMAIL=ops@ejemplo.invalid \
    docker compose -p validacion -f compose.yaml -f $combo --profile test --profile tools config --quiet \
    || fail "compose.yaml + $combo no es válido"
  echo "  ok compose.yaml + $combo"
done

step "2/6 Backend: pruebas unitarias e integración (PostgreSQL 18 real)"
"${compose[@]}" --profile test build backend-tests
"${compose[@]}" --profile test run --rm backend-tests

step "3/6 Frontend: pruebas unitarias y build de producción"
"${compose[@]}" --profile test build frontend-tests
"${compose[@]}" --profile test run --rm frontend-tests

step "4/6 Imágenes de ejecución y stack completo"
"${compose[@]}" build backend storefront admin
"${compose[@]}" up -d --wait gateway

step "5/6 Comprobaciones de infraestructura"
published="$("${compose[@]}" ps --format '{{.Service}} {{.Publishers}}' | grep -E '[0-9]+->' || true)"
[ -z "$published" ] || fail "el entorno de pruebas no debe publicar puertos: $published"
echo "  ok ningún servicio de pruebas publica puertos en el host"

app_psql=("${compose[@]}" exec -T db sh -c 'PGPASSWORD="$(cat /run/secrets/db_app_password)" psql -h 127.0.0.1 -U saludplena_app -d saludplena -v ON_ERROR_STOP=1 -tAc "$0"')
[ "$("${app_psql[@]}" "SELECT value FROM app_info WHERE key='schema_baseline'")" = "1" ] \
  || fail "el usuario runtime no puede leer app_info"
echo "  ok el usuario runtime (DML) lee datos"
if "${app_psql[@]}" "CREATE TABLE intento_ddl (id int)" >/dev/null 2>&1; then
  fail "el usuario runtime pudo crear una tabla (debe ser solo DML)"
fi
echo "  ok el usuario runtime NO puede ejecutar DDL"
[ "$("${app_psql[@]}" "SELECT max(version) FROM flyway_schema_history WHERE success")" = "1" ] \
  || fail "la migración V1 no está aplicada"
echo "  ok migración V1 aplicada por el job migration"

step "6/6 E2E con Playwright"
"${compose[@]}" --profile test run --rm e2e

if [ -f test-reports/backend/openapi.yaml ]; then
  mkdir -p docs/api
  cp test-reports/backend/openapi.yaml docs/api/openapi.yaml
  echo "  ok contrato OpenAPI actualizado en docs/api/openapi.yaml"
fi

step "Todas las pruebas pasaron"
