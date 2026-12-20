#!/usr/bin/env bash
# Simulacro: respalda un entorno de trabajo y lo restaura en otro proyecto de Compose con los volúmenes vacíos,
# comprueba que funcione, mide los tiempos y borra ese proyecto. No toca los datos del entorno de origen.
#   bash scripts/restore-drill.sh          con los datos de desarrollo
#   bash scripts/restore-drill.sh test     con los de scripts/test.sh y las imágenes de producción
#   bash scripts/restore-drill.sh dev --save   guarda en backups/ el ZIP que pasó las pruebas
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
# shellcheck source=scripts/lib.sh
. scripts/lib.sh
check() { echo "  ok $*"; }

export DRILL_SOURCE="${1:-dev}"
case "$DRILL_SOURCE:${2:-}" in
  dev:|test:|dev:--save) ;;
  *) die "Uso: bash scripts/restore-drill.sh dev [--save] o bash scripts/restore-drill.sh test" ;;
esac
cleanup_previous="$(docker volume ls -q --filter name=^saludplena-drill_)"
[ -z "$cleanup_previous" ] || die "Quedan volúmenes de un simulacro anterior: $cleanup_previous"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# Comparar también el contenido. Un precio modificado o una foto reasignada no cambia los conteos.
catalog_fingerprint() {
  local table query="SELECT ''"
  for table in brands brand_themes brand_sections brand_featured_products products product_images \
      product_wellness_goals categories wellness_goals bundles bundle_items bundle_images \
      site_settings order_settings store_texts content_pages media_assets media_variants; do
    query+=" || (SELECT sha256(convert_to(coalesce(string_agg(row_hash, '' ORDER BY row_hash), ''), 'UTF8'))::text
                FROM (SELECT sha256(convert_to(to_jsonb(t)::text, 'UTF8'))::text AS row_hash FROM $table t) values_to_check)"
  done
  compose exec -T db psql -XqAt -v ON_ERROR_STOP=1 -U postgres -d saludplena -c "$query" | tr -d '\r'
}
select_environment "$DRILL_SOURCE"
step "1/7 Respaldo nuevo de $DRILL_SOURCE"
started=$SECONDS
name="$(ops now MANUAL)"
[[ "$name" =~ ^saludplena-[0-9]{8}-[0-9]{6}-[0-9a-f]{8}\.zip$ ]] || die "Nombre de respaldo inesperado"
echo "  $name en $((SECONDS - started)) s"
compose exec -T ops cat "/backups/$name" > "$work/$name"
question="SELECT (SELECT count(*) FROM products) || '/' || (SELECT count(*) FROM orders) || '/' || (SELECT count(*) FROM users) || '/' || (SELECT count(*) FROM role_permissions) || '/' || (SELECT count(*) FROM media_variants)"
expected="$(compose exec -T db psql -U postgres -d saludplena -Atc "$question" | tr -d '\r')"
fingerprint="$(catalog_fingerprint)"

select_environment drill
# Par de claves de usar y tirar: la pública cifra en el servidor y la privada se queda fuera.
docker run --rm --entrypoint age-keygen saludplena/ops:local > "$work/clave.txt" 2>/dev/null
BACKUP_AGE_RECIPIENT="$(sed -n 's/^# public key: //p' "$work/clave.txt" | tr -d '\r')"
export BACKUP_AGE_RECIPIENT
cleanup() {
  compose --profile restore down --remove-orphans >/dev/null 2>&1 || true
  # Solo los volúmenes de este simulacro, por su nombre completo.
  docker volume rm saludplena-drill_{pg_data,media_data,backup_data,caddy_data,caddy_config,node_modules,npm_cache} >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

step "2/7 Aplicación vacía en otro proyecto"
started=$SECONDS
compose up -d --wait db backend ops >/dev/null 2>&1
echo "  en marcha en $((SECONDS - started)) s"

step "3/7 Un archivo dañado se rechaza"
size="$(wc -c < "$work/$name")"
mkdir "$work/malo"
head -c $((size / 2)) "$work/$name" > "$work/malo/$name"
if compose --profile restore run --rm -T --no-deps restore receive "$name" < "$work/malo/$name" 2> "$work/error"; then die "Aceptó un archivo cortado"; fi
check "cortado: $(sed -n 's/^MOTIVO: //p' "$work/error")"
# ZIP correcto por fuera, con el contenido cambiado.
forge() {
  compose --profile restore run --rm -T --no-deps --entrypoint bash restore -c '
    set -e; cd "$(mktemp -d)"; cat > a.zip; unzip -qq a.zip; '"$1"'
    find manifest.json SHA256SUMS database.dump media -type f | zip -q -X b.zip -@; cat b.zip' < "$work/$name" > "$work/malo/$name"
  if compose --profile restore run --rm -T --no-deps restore receive "$name" < "$work/malo/$name" 2> "$work/error" \
    && compose --profile restore run --rm -T --no-deps restore prepare "$name" 2> "$work/error"; then die "Aceptó un respaldo alterado: $2"; fi
  compose exec -T ops rm -f "/backups/$name"
  check "$2: $(sed -n 's/^MOTIVO: //p' "$work/error")"
}
forge 'sed -i s/saludplena/otracosa/ database.dump' "contenido alterado"
forge 'mkdir -p media/public/x; echo 1 > media/public/x/a.sh' "archivo ajeno"
if [ "${expected##*/}" -gt 0 ]; then
  forge 'mv media omitida; mkdir media; sha256sum manifest.json database.dump > SHA256SUMS' "faltan todas las imágenes"
  grep -q 'MOTIVO: Faltan .* imágenes' "$work/error" || die "No se detectó la ausencia de imágenes"
fi
forge 'sed -i -E "s/(\"schemaVersion\": )[0-9]+/\1 999/" manifest.json; grep -v manifest.json SHA256SUMS > s; sha256sum manifest.json >> s; mv s SHA256SUMS' "versión más nueva"

step "4/7 Restauración"
RESTORE_SERVICES="db backend ops" bash scripts/restore.sh drill "$work/$name" --yes

step "5/7 Comprobaciones"
actual="$(compose exec -T db psql -U postgres -d saludplena -Atc "$question" | tr -d '\r')"
[ "$actual" = "$expected" ] || die "Los conteos no coinciden: $expected en el origen, $actual restaurado"
check "productos/pedidos/usuarios/permisos/imágenes: $actual"
[ "$(catalog_fingerprint)" = "$fingerprint" ] || die "Cambió el catálogo o la configuración. Repite sin editar la tienda."
check "coinciden las marcas, precios, productos, combos, fotos, ajustes, QR y textos"
missing="$(compose exec -T db psql -U postgres -d saludplena -Atc "SELECT 'public/' || storage_key FROM media_variants UNION ALL SELECT 'private/' || storage_key FROM media_assets" \
  | tr -d '\r' | compose exec -T backend sh -c 'while read -r key; do [ -e "/app/media/$key" ] || echo "$key"; done')"
[ -z "$missing" ] || die "Faltan imágenes: $missing"
check "todas las imágenes están en su sitio"
total="$(compose exec -T backend curl -fsS "http://127.0.0.1:8080/api/v1/public/products" | sed -E 's/.*"total":([0-9]+).*/\1/')"
[[ "$total" =~ ^[0-9]+$ ]] || die "La API no devuelve el total de productos"
published="$(compose exec -T db psql -U postgres -d saludplena -Atc "SELECT count(*) FROM products p JOIN brands b ON b.id=p.brand_id WHERE p.publication_status='PUBLISHED' AND b.status='PUBLISHED'" | tr -d '\r')"
[ "$total" = "$published" ] || die "La API devuelve $total productos, se esperaban $published"
check "la API restaurada devuelve $total productos, con el usuario de la base sin privilegios de administración"
[ "$(compose exec -T db psql -U postgres -d saludplena -Atc "SELECT count(*) FROM spring_session" | tr -d '\r')" = 0 ] || die "Se restauraron sesiones"
check "no se restauraron sesiones abiertas"
compose exec -T db psql -U postgres -d saludplena -Atc "SELECT action FROM audit_logs ORDER BY id DESC LIMIT 1" | grep -q backup.restored || die "Falta el registro en auditoría"
check "la restauración quedó en la auditoría"

step "6/7 Copia externa cifrada, rotación y eliminación"
mkdir "$work/externo"
EXTERNAL="$work/externo" BACKUP_UPLOAD_COMMAND='cp "$1" "$EXTERNAL/"' bash scripts/backup.sh drill copy > /dev/null
[ -s "$work/externo/$name.age" ] || die "No llegó la copia externa"
[ "$(head -c 21 "$work/externo/$name.age")" = "age-encryption.org/v1" ] || die "La copia externa no está cifrada"
[ -z "$(ops pending-copies)" ] || die "Quedaron copias sin anotar"
bash scripts/restore.sh drill "$work/externo/$name.age" --key "$work/clave.txt" --check > "$work/salida" 2>&1 || { cat "$work/salida" >&2; die "La copia externa no se pudo restaurar"; }
check "la copia cifrada se descifra con la clave privada y se puede restaurar"
# Cuarenta días de respaldos diarios: deben quedar 7 diarios y el último de cada una de 4 semanas.
compose exec -T db psql -q -U postgres -d saludplena -v ON_ERROR_STOP=1 <<'SQL'
UPDATE backup_settings SET daily_enabled = false;
INSERT INTO backups (origin, status, requested_at, finished_at, file_name, size_bytes, checksum)
SELECT 'SCHEDULED', 'READY', now() - make_interval(days => n), now() - make_interval(days => n),
       'saludplena-' || to_char(now() - make_interval(days => n), 'YYYYMMDD') || '-000000-00000000.zip', 1, repeat('0', 64)
  FROM generate_series(1, 40) n;
SQL
compose exec -T db psql -U postgres -d saludplena -Atc "SELECT file_name FROM backups WHERE file_name LIKE '%-000000-00000000.zip'" | tr -d '\r' \
  | compose exec -T ops sh -c 'while read -r file; do echo 1 > "/backups/$file"; done'
ops now MANUAL > /dev/null
ops rotate 2> /dev/null
kept="$(compose exec -T db psql -U postgres -d saludplena -Atc "SELECT count(*) FILTER (WHERE file_name LIKE '%-000000-00000000.zip') || ' ' || count(DISTINCT date_trunc('week', requested_at AT TIME ZONE 'America/La_Paz')) || ' ' || count(*) FILTER (WHERE requested_at > now() - interval '7 days 1 hour') FROM backups WHERE origin = 'SCHEDULED' AND status = 'READY'" | tr -d '\r')"
on_disk="$(compose exec -T ops sh -c 'ls /backups/*-000000-00000000.zip | wc -l' | tr -d '\r ')"
# Según la hora, el simulacro también creó al arrancar el diario de verdad: cuenta para los días y semanas.
[ "$kept" = "$on_disk 4 7" ] || die "La rotación dejó: $kept; en disco: $on_disk"
check "de 40 diarios simulados quedan ${kept%% *}: los de 7 días y el último de 4 semanas"
# Con el usuario de la web, que solo puede anotar el pedido. Aunque los pida todos, queda el más nuevo.
app_sql() { compose exec -T db sh -c 'PGPASSWORD="$(cat /run/secrets/db_app_password)" psql -h 127.0.0.1 -U saludplena_app -d saludplena -v ON_ERROR_STOP=1 -qAtc "$0"' "$1" | tr -d '\r'; }
if app_sql "UPDATE backups SET status = 'DELETED'" 2> /dev/null; then die "La web pudo cambiar la lista de respaldos"; fi
newest="$(app_sql "SELECT file_name FROM backups WHERE status = 'READY' ORDER BY requested_at DESC LIMIT 1")"
app_sql "UPDATE backups SET delete_requested_at = now(), delete_requested_by = 'simulacro' WHERE status = 'READY'"
for _ in $(seq 30); do
  on_disk="$(compose exec -T ops sh -c 'cd /backups && ls saludplena-*.zip' | tr -d '\r')"
  [ "$on_disk" != "$newest" ] || break
  sleep 2
done
[ "$on_disk" = "$newest" ] || die "Al eliminar desde el panel quedaron: $on_disk"
[ "$(app_sql "SELECT count(*) FROM backups WHERE status = 'READY'")" = 1 ] || die "La lista no coincide con el disco"
check "al eliminar desde el panel se borran los archivos y siempre queda el más nuevo"

step "7/7 Vuelta atrás"
RESTORE_SERVICES="db backend ops" bash scripts/restore.sh drill --undo --yes > /dev/null 2>&1
[ "$(compose exec -T db psql -U postgres -d saludplena -Atc "SELECT count(*) FROM products" | tr -d '\r')" = 0 ] || die "No volvió a los datos anteriores"
check "la aplicación usa otra vez los datos anteriores a la restauración"
if [ "${2:-}" = --save ]; then
  mkdir -p backups
  [ ! -L backups ] && [ ! -e "backups/$name" ] || die "Revisa el destino backups/ antes de copiar"
  (set -o noclobber; cat "$work/$name" > "backups/$name")
  cmp -s "$work/$name" "backups/$name" || die "La copia local no coincide con el archivo comprobado"
  check "copia verificada en backups/$name. Contiene datos privados. Guárdala en un lugar seguro."
fi
step "Simulacro correcto"
