#!/usr/bin/env bash
# Pruebas completas en contenedores (mismo flujo en local y en CI). Requiere solo Git y Docker.
#   1. Validación de Compose (dev, test, prod, staging)
#   2. Backend: unitarias + integración con PostgreSQL real
#   3. Frontend: unitarias + build de producción
#   4. Imágenes de ejecución reales levantadas con el gateway de producción
#   5. Comprobaciones de infraestructura (privilegios de la base, puertos)
#   6. E2E con Playwright (Chromium, Firefox, WebKit y móvil)
#   7. Las imágenes sobreviven a recrear los contenedores; originales y QR no son públicos
#   8. Respaldo y restauración en otro proyecto vacío (scripts/restore-drill.sh)
#   9. Ensayo de lanzamiento: desplegar, actualizar, volver atrás y fallar (scripts/release-drill.sh)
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

bash scripts/init-secrets.sh >/dev/null
mkdir -p test-reports

step "1/9 Validando Compose"
for combo in "compose.dev.yaml" "compose.test.yaml" "compose.prod.yaml" "compose.prod.yaml -f compose.staging.yaml" \
  "compose.prod.yaml -f compose.rehearsal.yaml" "compose.dev.yaml -f compose.drill.yaml"; do
  # shellcheck disable=SC2086
  SITE_DOMAIN=ejemplo.invalid ACME_EMAIL=ops@ejemplo.invalid \
    docker compose -p validacion -f compose.yaml -f $combo --profile test --profile tools --profile restore config --quiet \
    || fail "compose.yaml + $combo no es válido"
  echo "  ok compose.yaml + $combo"
done

step "2/9 Backend: pruebas unitarias e integración (PostgreSQL 18 real)"
"${compose[@]}" --profile test build backend-tests
"${compose[@]}" --profile test run --rm backend-tests

step "3/9 Frontend: pruebas unitarias y build de producción"
"${compose[@]}" --profile test build frontend-tests
"${compose[@]}" --profile test run --rm frontend-tests

step "4/9 Imágenes de ejecución y stack completo"
"${compose[@]}" build backend storefront admin ops
# Base nueva (vive en tmpfs): las pruebas de integración dejaron datos y el job de migraciones y el
# administrador inicial deben probarse desde cero.
"${compose[@]}" rm -sf db >/dev/null 2>&1
"${compose[@]}" up -d --wait gateway

step "5/9 Comprobaciones de infraestructura"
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
[ "$("${app_psql[@]}" "SELECT max(version::int) FROM flyway_schema_history WHERE success")" = "$(ls backend/src/main/resources/db/migration | sed -E 's/^V([0-9]+)__.*/\1/' | sort -n | tail -1)" ] \
  || fail "hay migraciones sin aplicar"
echo "  ok todas las migraciones aplicadas por el job migration"

step "6/9 E2E con Playwright"
"${compose[@]}" --profile test run --rm e2e

step "7/9 Persistencia y privacidad de las imágenes"
query() { "${app_psql[@]}" "$1" | tr -d '\r'; }
variants="$(query "SELECT count(*) FROM media_variants")"
[ "$variants" -gt 0 ] || fail "las pruebas E2E no dejaron imágenes que comprobar"
"${compose[@]}" up -d --wait --force-recreate backend gateway >/dev/null 2>&1
# Todas las variantes registradas siguen en disco, vistas desde el gateway.
missing="$(query "SELECT storage_key FROM media_variants" \
  | "${compose[@]}" exec -T gateway sh -c 'while read -r key; do [ -s "/srv/media/public/$key" ] || echo "$key"; done')"
[ -z "$missing" ] || fail "faltan variantes después de recrear los contenedores: $missing"
echo "  ok $variants variantes siguen disponibles tras recrear backend y gateway"
missing="$(query "SELECT storage_key FROM media_assets" \
  | "${compose[@]}" exec -T backend sh -c 'while read -r key; do ls "/app/media/private/$key"/original.* >/dev/null 2>&1 || echo "$key"; done')"
[ -z "$missing" ] || fail "faltan originales después de recrear los contenedores: $missing"
echo "  ok los originales se conservan en el almacenamiento privado"
# Las rutas van dentro de sh -c: sueltas, Git Bash las convierte en rutas de Windows. Cada resultado se guarda
# antes de compararlo para que un error del comando detenga el script y no cuente como «no hay nada».
visible="$("${compose[@]}" exec -T gateway sh -c 'ls -A /srv/media' | tr -d '\r')"
[ "$visible" = "public" ] || fail "el gateway solo debe ver la carpeta pública de medios, y ve: $visible"
originals="$("${compose[@]}" exec -T gateway sh -c 'find /srv/media -name "original.*"')"
[ -z "$originals" ] || fail "hay originales en la carpeta pública: $originals"
[ "$(query "SELECT count(*) FROM media_assets WHERE purpose = 'QR'")" -gt 0 ] || fail "falta el QR de prueba"
exposed="$(query "SELECT storage_key FROM media_assets WHERE purpose = 'QR'" \
  | "${compose[@]}" exec -T gateway sh -c 'while read -r key; do [ ! -e "/srv/media/public/$key" ] || echo "$key"; done')"
[ -z "$exposed" ] || fail "hay un QR en la carpeta pública: $exposed"
echo "  ok el gateway no ve originales ni códigos QR"

step "8/9 Respaldo y restauración en un proyecto vacío"
"${compose[@]}" up -d ops >/dev/null 2>&1
bash scripts/restore-drill.sh test

step "9/9 Ensayo de lanzamiento con la configuración de producción"
bash scripts/release-drill.sh test

if [ -f test-reports/backend/openapi.yaml ]; then
  mkdir -p docs/api
  cp test-reports/backend/openapi.yaml docs/api/openapi.yaml
  cp test-reports/backend/permissions.md docs/api/permissions.md
  echo "  ok contrato OpenAPI y matriz de permisos actualizados en docs/api/"
fi

step "Todas las pruebas pasaron"
