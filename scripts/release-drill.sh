#!/usr/bin/env bash
# Ensayo de un lanzamiento con las imágenes y la configuración de producción, en un proyecto aparte:
# desplegar, pasar a él los datos de este equipo con un respaldo, actualizar con una migración, volver atrás y un despliegue que falla.
#   bash scripts/release-drill.sh          con los datos de desarrollo
#   bash scripts/release-drill.sh test     con los de scripts/test.sh
#   KEEP=1 bash scripts/release-drill.sh   lo deja en marcha en https://localhost:9443 (KEEP=0 lo borra)
set -euo pipefail
cd "$(dirname "$0")/.."
# shellcheck source=scripts/lib.sh
. scripts/lib.sh
export SITE_DOMAIN=localhost ACME_EMAIL=ensayo@ejemplo.invalid HTTPS_PORT=9443 APP_VERSION=rehearsal
mkdir -p .state
# Ruta relativa: en Git Bash, Docker y curl no entienden /tmp.
work="$(mktemp -d .state/ensayo.XXXXXX)"
# El ensayo tiene sus propias claves, como el servidor: nada del respaldo puede depender de las de este equipo.
rehearse() { export SECRETS_DIR="./$work/secrets"; select_environment rehearsal; }
check() { echo "  ok $*"; }
sql() { compose exec -T db psql -U postgres -d saludplena -Atc "$1" | tr -d '\r'; }
# Lo que no se quiere volver a cargar: catálogo, ajustes, textos, QR y cuentas del panel con su contraseña.
totals() {
  sql "SELECT concat_ws('/', (SELECT count(*) FROM brands), (SELECT count(*) FROM products), (SELECT count(*) FROM bundles),
    (SELECT count(*) FROM orders), (SELECT count(*) FROM media_assets),
    (SELECT left(md5(concat((SELECT to_jsonb(s) FROM site_settings s), (SELECT to_jsonb(o) FROM order_settings o),
      (SELECT to_jsonb(t) FROM store_texts t), (SELECT jsonb_agg(p ORDER BY slug) FROM content_pages p))), 8)),
    (SELECT left(md5(string_agg(username || password_hash, ',' ORDER BY username)), 8) FROM users))"
}

cleanup() {
  select_environment rehearsal
  compose --profile restore down --remove-orphans >/dev/null 2>&1 || true
  docker volume rm saludplena-rehearsal_{pg_data,media_data,backup_data,caddy_data,caddy_config} >/dev/null 2>&1 || true
  docker image rm saludplena/{backend,storefront,admin,ops}:rehearsal saludplena/backend:rehearsal-{next,broken} >/dev/null 2>&1 || true
  rm -rf "$work" release-rehearsal.yaml .state/release-rehearsal-previous.yaml
}
if [ "${KEEP:-}" = 0 ]; then cleanup; rm -rf .state/ensayo.*; exit 0; fi
trap '[ -n "${KEEP:-}" ] || cleanup' EXIT
[ ! -f release-rehearsal.yaml ] || die "Hay un ensayo en marcha. Bórralo con: KEEP=0 bash scripts/release-drill.sh"
bash scripts/init-secrets.sh >/dev/null
SECRETS_DIR="$work/secrets" bash scripts/init-secrets.sh >/dev/null

step "1/6 Imágenes de producción y respaldo de origen"
rehearse
compose build --quiet backend storefront admin ops
unset SECRETS_DIR
select_environment "${1:-dev}"
name="$(ops now MANUAL)"
compose exec -T ops cat "/backups/$name" > "$work/$name"
source_totals="$(totals)"
rehearse
latest="$(find backend/src/main/resources/db/migration -name 'V*.sql' | sed -E 's/.*V([0-9]+)__.*/\1/' | sort -n | tail -1)"
next=$((latest + 1))
release() { # release VERSIÓN IMAGEN_DEL_BACKEND
  cat > "$work/$1.yaml" <<YAML
x-release:
  version: $1
services:
  migration: { image: "$2" }
  backend: { image: "$2" }
YAML
}
derived() { # derived ETIQUETA SQL: la misma aplicación con una migración más
  mkdir -p "$work/$1"
  echo "$2" > "$work/$1/V${next}__rehearsal.sql"
  printf 'FROM saludplena/backend:rehearsal\nCOPY V%s__rehearsal.sql /app/BOOT-INF/classes/db/migration/\n' "$next" > "$work/$1/Dockerfile"
  docker build -q -t "saludplena/backend:$1" "$work/$1" >/dev/null
}
release actual saludplena/backend:rehearsal
derived rehearsal-next "ALTER TABLE products ADD COLUMN rehearsal varchar(20);"
release siguiente saludplena/backend:rehearsal-next
derived rehearsal-broken "ALTER TABLE tabla_que_no_existe ADD COLUMN x int;"
release rota saludplena/backend:rehearsal-broken
get() { curl -ksS -m 20 "https://localhost:9443$1"; }
total() { get "/api/v1/public/products" | sed -E 's/.*"total":([0-9]+).*/\1/'; }

step "2/6 Primer despliegue, con la base vacía"
started=$SECONDS
bash scripts/deploy.sh rehearsal "$work/actual.yaml" > "$work/salida" 2>&1 || { cat "$work/salida" >&2; die "No se pudo desplegar"; }
rehearse
check "desplegado en $((SECONDS - started)) s"
[ "$(compose exec -T backend id -u | tr -d '\r')" = 10001 ] || die "El backend no debe correr como root"
published="$(compose ps --format '{{.Service}} {{.Ports}}' | grep -- '->' | grep -v '^gateway ' || true)"
[ -z "$published" ] || die "Solo el gateway publica puertos: $published"
check "solo el gateway publica puertos y el backend no corre como root"

step "3/6 Los datos de este equipo pasan al servidor, que tiene otras claves"
cmp -s secrets/db_app_password "$work/secrets/db_app_password" && die "El ensayo debe usar otras claves"
bash scripts/restore.sh rehearsal "$work/$name" --yes 2>&1 | grep -E "Comprobado|Total" || die "No se pudo restaurar"
products="$(total)"
[ "$products" -gt 0 ] || die "La tienda restaurada no tiene productos"
image="$(sql "SELECT storage_key FROM media_variants LIMIT 1")"
[ -z "$image" ] || [ "$(curl -ksS -o .state/response -w '%{http_code}' "https://localhost:9443/media/$image")" = 200 ] || die "Una foto restaurada no se ve"
[ "$(totals)" = "$source_totals" ] || die "Los datos no son los mismos: $source_totals en el origen y $(totals) aquí"
check "$products productos a la venta y sus fotos; marcas/productos/combos/pedidos/fotos/textos/usuarios: $source_totals"
for _ in $(seq 30); do ops status | grep -qE '^worker_seconds=[0-9]+$' && break; sleep 1; done
ops status | grep -qE '^worker_seconds=[0-9]+$' || die "El servicio de respaldos no da señal después de restaurar"
check "el servicio de respaldos sigue trabajando"

step "4/6 Actualización con una migración"
started=$SECONDS
bash scripts/deploy.sh rehearsal "$work/siguiente.yaml" > "$work/salida" 2>&1 || { cat "$work/salida" >&2; die "No se pudo actualizar"; }
[ "$(sql "SELECT max(version::int) FROM flyway_schema_history WHERE success")" = "$next" ] || die "No se aplicó la migración"
check "esquema $next en $((SECONDS - started)) s, $(total) productos"

step "5/6 Vuelta a la versión anterior, con el esquema nuevo"
started=$SECONDS
bash scripts/deploy.sh rehearsal --rollback > "$work/salida" 2>&1 || { cat "$work/salida" >&2; die "No se pudo volver"; }
[ "$(compose images --format json backend | grep -c rehearsal-next)" = 0 ] || die "Sigue la versión nueva"
[ "$(total)" = "$products" ] || die "La versión anterior no lee los productos"
check "la versión anterior funciona con el esquema $next, en $((SECONDS - started)) s"

step "6/6 Un despliegue que falla no deja el sitio caído"
sql "DELETE FROM flyway_schema_history WHERE version = '$next'; ALTER TABLE products DROP COLUMN rehearsal" >/dev/null
if bash scripts/deploy.sh rehearsal "$work/rota.yaml" > "$work/salida" 2>&1; then die "Aceptó una migración rota"; fi
grep -q "Se volvió a actual" "$work/salida" || { cat "$work/salida" >&2; die "No volvió a la versión anterior"; }
[ "$(total)" = "$products" ] || die "El sitio no quedó bien"
check "volvió solo a la versión que funcionaba"
compose stop storefront >/dev/null 2>&1
[ "$(curl -ksS -o "$work/pagina" -w '%{http_code}' https://localhost:9443/)" = 503 ] || die "Sin la tienda, el gateway debe responder 503"
grep -q "vuelve en unos minutos" "$work/pagina" || die "Falta la página de mantenimiento"
compose up -d --wait storefront >/dev/null 2>&1
check "con la tienda detenida se ve la página de mantenimiento"
[ -z "${KEEP:-}" ] || echo "Sigue en marcha en https://localhost:9443"
step "Ensayo correcto"
