#!/usr/bin/env bash
# Respaldos y restauración. Corre en su propio contenedor, sin puertos ni acceso a Docker.
#
#   loop                     atiende las solicitudes del panel y el respaldo diario (servicio ops)
#   now [ORIGEN]             crea un respaldo y escribe el nombre del archivo
#   status                   estado para las alertas, en líneas clave=valor
#   verify ARCHIVO           comprueba un respaldo sin restaurarlo
#   receive NOMBRE           guarda en el volumen un respaldo que llega por la entrada estándar
#   encrypt ARCHIVO          escribe en la salida el respaldo cifrado para BACKUP_AGE_RECIPIENT
#   decrypt                  lee la clave privada, «---» y el archivo cifrado; escribe el respaldo
#   requested                archivo que se pidió restaurar en el panel
#   pending-copies           respaldos que todavía no salieron del servidor
#   mark-copied ARCHIVO      anota que la copia externa llegó
# Solo en el servicio restore, que además tiene la clave del superusuario:
#   prepare ARCHIVO          restaura en una base aparte y la comprueba; el sitio sigue funcionando
#   swap                     pone esa base en uso y guarda la anterior
#   finish ARCHIVO           después de migrar: conserva la lista de respaldos y lo registra en auditoría
#   undo                     vuelve a la base anterior
#   discard                  borra la base preparada
#   drop-previous            borra la base anterior cuando ya no hace falta
set -Eeuo pipefail
umask 027
export HOME=/tmp PGCONNECT_TIMEOUT=10

BACKUPS=/backups
MEDIA=/media
WORK="$BACKUPS/.work"
LIVE="${PGDATABASE:-saludplena}"
NEXT="${LIVE}_restore"
PREVIOUS="${LIVE}_previous"
MIGRATOR=saludplena_migrator
APP=saludplena_app
NAME='saludplena-[0-9]{8}-[0-9]{6}-[0-9a-f]{8}\.zip'
# Sesiones, correos pendientes y cargas a medias no se respaldan. Tampoco la lista de respaldos: describe el
# disco de este servidor y se conserva aparte al restaurar.
TEMPORARY=(spring_session spring_session_attributes notification_outbox import_jobs import_rows import_photos
  backups restore_requests backup_worker)

log() { printf '%s %s\n' "$(date -u +%FT%TZ)" "$*" >&2; }
# El motivo llega al panel: sin rutas, claves ni mensajes internos.
fail() { printf 'MOTIVO: %s\n' "$*" >&2; exit 1; }
trap 'log "Falló la línea $LINENO de ops $ORDER"' ERR

secret() { cat "/run/secrets/$1"; }
as_migrator() { PGUSER=$MIGRATOR PGPASSWORD="$(secret db_migrator_password)" "$@"; }
as_superuser() { PGUSER=postgres PGPASSWORD="$(secret db_superuser_password)" "$@"; }
# La consulta va por la entrada estándar: solo ahí psql sustituye :'variables' sin riesgo.
sql() { as_migrator psql -XqAt -v ON_ERROR_STOP=1 -d "$LIVE" "$@"; }
admin_sql() { as_superuser psql -XqAt -v ON_ERROR_STOP=1 -d postgres; }

lock() {
  exec 9>"$BACKUPS/.lock"
  flock -w "${1:-1800}" 9 || fail "Ya hay otra operación de respaldo en curso."
}

archive() {
  [[ "$1" =~ ^$NAME$ ]] || fail "El nombre del respaldo no es válido."
  [ -f "$BACKUPS/$1" ] || fail "El respaldo no está en el servidor."
  printf '%s/%s' "$BACKUPS" "$1"
}

free_bytes() { df -PB1 "$BACKUPS" | awk 'NR==2 {print $4}'; }

row_counts="SELECT jsonb_object_agg(relname, (xpath('/row/n/text()',
    query_to_xml(format('SELECT count(*) AS n FROM public.%I', relname), FALSE, TRUE, '')))[1]::text::bigint)
  FROM pg_class WHERE relkind = 'r' AND relnamespace = 'public'::regnamespace
   AND relname <> ALL ('{$(IFS=,; echo "${TEMPORARY[*]}")}')"
media_expected="SELECT 'private/' || storage_key || '/original' FROM media_assets
  UNION ALL SELECT 'public/' || storage_key FROM media_variants"

# Cruza lo que la base espera (stdin) con los archivos de una carpeta: los presentes van a $2, el resto a $3.
match_media() {
  : > "$2"; : > "$3"
  # Una copia sin imágenes no tiene necesariamente un directorio media.
  if [ -d "$1" ]; then
    (cd "$1" && for folder in private public; do
      if [ -d "$folder" ]; then find "$folder" -type f; fi
    done) > "$2.stored"
  else
    : > "$2.stored"
  fi
  awk -v found="$2" -v missing="$3" '
    FILENAME != "-" { stored[$0]; if (/^private\//) { key = $0; sub(/\.[a-z]+$/, "", key); original[key] = $0 } next }
    $0 in stored { print > found; next }
    $0 in original { print original[$0] > found; next }
    { print > missing }' "$2.stored" -
  rm -f "$2.stored"
}

# --- Crear -------------------------------------------------------------------------------------------------

# Corre en un proceso propio para que cualquier error la detenga.
build() {
  local id=$1 dir="$WORK/backup" snapshot needed name
  rm -rf "$dir"; mkdir -p "$dir"
  needed="$(sql <<<"SELECT (pg_database_size(current_database())
      + coalesce((SELECT sum(size_bytes) FROM media_assets), 0)
      + coalesce((SELECT sum(size_bytes) FROM media_variants), 0)) * 2 + 209715200")"
  [ "$(free_bytes)" -ge "${needed%%.*}" ] || fail "No hay espacio suficiente en el disco del servidor."

  # Una sola foto de la base para el volcado, los conteos y la lista de imágenes.
  coproc HOLD { sql; }
  echo "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SELECT pg_export_snapshot();" >&"${HOLD[1]}"
  read -r -t 30 snapshot <&"${HOLD[0]}" || fail "No se pudo leer la base de datos."
  view() {
    printf "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET TRANSACTION SNAPSHOT '%s';\n%s;\nCOMMIT;\n" \
      "$snapshot" "$1" | sql "${@:2}"
  }

  as_migrator pg_dump -d "$LIVE" --snapshot="$snapshot" --format=custom --no-owner \
    "${TEMPORARY[@]/#/--exclude-table-data=public.}" --file="$dir/database.dump"
  view "$media_expected" | match_media "$MEDIA" "$dir/files" "$dir/missing"
  view "SELECT jsonb_pretty(jsonb_build_object('format', 1, 'id', :'id', 'createdAt', now(),
      'appVersion', :'app', 'postgresVersion', current_setting('server_version'),
      'schemaVersion', (SELECT max(version::integer) FROM flyway_schema_history WHERE success),
      'origin', (SELECT origin FROM backups WHERE id = :'id'),
      'mediaFiles', :files, 'missingMedia', :missing, 'rows', ($row_counts)))" \
    -v id="$id" -v app="${APP_VERSION:-local}" -v files="$(wc -l < "$dir/files")" \
    -v missing="$(wc -l < "$dir/missing")" > "$dir/manifest.json"
  eval "exec ${HOLD[1]}>&-"

  ln -s "$MEDIA" "$dir/media"
  sed -i 's#^#media/#' "$dir/files"
  (
    cd "$dir"
    { printf '%s\n' database.dump manifest.json; cat files; } | xargs -d '\n' sha256sum > SHA256SUMS
    # Las imágenes y el volcado ya están comprimidos.
    { printf '%s\n' manifest.json SHA256SUMS database.dump; cat files; } \
      | zip -q -X -n .dump:.avif:.webp:.png:.jpg:.jpeg backup.zip -@
    unzip -tqq backup.zip
  )

  name="saludplena-$(date -u +%Y%m%d-%H%M%S)-${id:0:8}.zip"
  local checksum size
  checksum="$(sha256sum "$dir/backup.zip" | cut -d' ' -f1)"
  size="$(stat -c %s "$dir/backup.zip")"
  sync "$dir/backup.zip"
  mv "$dir/backup.zip" "$BACKUPS/$name"
  sql -v id="$id" -v name="$name" -v size="$size" -v sum="$checksum" -v manifest="$(cat "$dir/manifest.json")" <<'SQL'
UPDATE backups SET status = 'READY', finished_at = now(), file_name = :'name', size_bytes = :size, checksum = :'sum',
    schema_version = (:'manifest'::jsonb ->> 'schemaVersion')::integer, app_version = :'manifest'::jsonb ->> 'appVersion',
    notice = CASE WHEN (:'manifest'::jsonb ->> 'missingMedia')::integer > 0
        THEN 'Faltan ' || (:'manifest'::jsonb ->> 'missingMedia') || ' imágenes que ya no están en el servidor.' END
 WHERE id = :'id';
SQL
  rm -rf "$dir"
  log "Respaldo $name listo ($size bytes)"
}

create() {
  local id=$1 reason
  sql -v id="$id" <<<"UPDATE backups SET status = 'RUNNING' WHERE id = :'id'"
  mkdir -p "$WORK"
  if "$0" build "$id" 2> >(tee "$WORK/error" >&2); then
    return 0
  fi
  sleep 0.2
  reason="$(sed -n 's/^MOTIVO: //p' "$WORK/error" | tail -1)"
  rm -rf "$WORK/backup"
  sql -v id="$id" -v reason="${reason:-No se pudo crear. Revisa el registro del servicio ops.}" \
    <<<"UPDATE backups SET status = 'FAILED', finished_at = now(), notice = :'reason' WHERE id = :'id'"
  return 1
}

# --- Atender -----------------------------------------------------------------------------------------------

# La lista siempre dice lo que hay en el disco, también después de una restauración o de una mudanza.
reconcile() {
  local file name
  sql <<<"UPDATE backups SET status = 'FAILED', finished_at = now(), notice = 'Se interrumpió antes de terminar.'
           WHERE status = 'RUNNING'"
  sql <<<"SELECT file_name FROM backups WHERE status = 'READY'" | while read -r name; do
    [ -f "$BACKUPS/$name" ] || sql -v name="$name" <<<"UPDATE backups SET status = 'DELETED',
        notice = 'El archivo ya no está en el servidor.' WHERE file_name = :'name'"
  done
  for file in "$BACKUPS"/saludplena-*.zip; do
    name="$(basename "$file")"
    [[ "$name" =~ ^$NAME$ ]] || continue
    [ -z "$(sql -v name="$name" <<<"SELECT 1 FROM backups WHERE file_name = :'name'")" ] || continue
    sql -v name="$name" -v size="$(stat -c %s "$file")" -v sum="$(sha256sum "$file" | cut -d' ' -f1)" \
      -v manifest="$(unzip -p "$file" manifest.json)" <<'SQL' || log "No se pudo leer $name"
INSERT INTO backups (origin, status, requested_at, finished_at, file_name, size_bytes, checksum, schema_version, app_version)
SELECT coalesce(m ->> 'origin', 'MANUAL'), 'READY', (m ->> 'createdAt')::timestamptz, (m ->> 'createdAt')::timestamptz,
       :'name', :size, :'sum', (m ->> 'schemaVersion')::integer, m ->> 'appVersion'
  FROM (SELECT :'manifest'::jsonb AS m) AS manifest;
SQL
  done
}

# Uno al día desde la hora elegida. Si falla, lo intenta otras dos veces, con media hora entre cada una.
schedule() {
  sql <<'SQL'
WITH clock AS (SELECT now() AT TIME ZONE 'America/La_Paz' AS t),
today AS (SELECT b.* FROM backups b, clock
           WHERE origin = 'SCHEDULED' AND (requested_at AT TIME ZONE 'America/La_Paz')::date = clock.t::date)
INSERT INTO backups (origin)
SELECT 'SCHEDULED' FROM backup_settings s, clock
 WHERE s.daily_enabled AND clock.t::time >= s.daily_at
   AND NOT EXISTS (SELECT 1 FROM today WHERE status <> 'FAILED' OR requested_at > now() - interval '30 minutes')
   AND (SELECT count(*) FROM today) < 3
ON CONFLICT DO NOTHING;
SQL
}

remove() {
  rm -f "$(archive "$1")" \
    && sql -v name="$1" <<<"UPDATE backups SET status = 'DELETED' WHERE file_name = :'name'" \
    && log "Respaldo $1 borrado $2"
}

# Los que se eliminaron en el panel. Aunque el panel ya lo comprueba, aquí tampoco se borra el último ni uno
# pedido para restaurar.
erase() {
  sql <<'SQL' | while read -r name; do
SELECT file_name FROM backups
 WHERE status = 'READY' AND delete_requested_at IS NOT NULL
   AND id <> (SELECT id FROM backups WHERE status = 'READY' ORDER BY requested_at DESC LIMIT 1)
   AND id NOT IN (SELECT backup_id FROM restore_requests WHERE status = 'REQUESTED');
SQL
    remove "$name" "a pedido del panel"
  done
}

# Conserva el más nuevo de cada día y de cada semana. Nunca borra el último ni uno pedido para restaurar.
rotate() {
  sql <<'SQL' | while read -r name; do
WITH s AS (SELECT * FROM backup_settings),
ready AS (SELECT id, file_name, origin, requested_at, (requested_at AT TIME ZONE 'America/La_Paz')::date AS day
            FROM backups WHERE status = 'READY'),
daily AS (SELECT id FROM (SELECT DISTINCT ON (day) id, day FROM ready WHERE origin = 'SCHEDULED'
            ORDER BY day DESC, requested_at DESC) d ORDER BY day DESC LIMIT (SELECT keep_daily FROM s)),
weekly AS (SELECT id FROM (SELECT DISTINCT ON (date_trunc('week', day)) id, day FROM ready WHERE origin = 'SCHEDULED'
            ORDER BY date_trunc('week', day) DESC, requested_at DESC) w ORDER BY day DESC LIMIT (SELECT keep_weekly FROM s))
SELECT r.file_name FROM ready r, s
 WHERE CASE WHEN r.origin = 'SCHEDULED' THEN r.id NOT IN (TABLE daily) AND r.id NOT IN (TABLE weekly)
            ELSE r.requested_at < now() - make_interval(days => s.keep_days) END
   AND r.id <> (SELECT id FROM ready ORDER BY requested_at DESC LIMIT 1)
   AND r.id NOT IN (SELECT backup_id FROM restore_requests WHERE status = 'REQUESTED');
SQL
    remove "$name" "por antigüedad"
  done
}

tick() {
  local id
  lock 1
  reconcile
  # Antes de crear otro, para liberar espacio. Si falla, no impide los respaldos.
  erase || log "No se pudo borrar un respaldo eliminado en el panel; se reintenta"
  schedule
  id="$(sql <<<"SELECT id FROM backups WHERE status = 'REQUESTED' LIMIT 1")"
  if [ -n "$id" ]; then
    create "$id" || true
    rotate
  fi
  # Después de restaurar la fila no existe: los respaldos no la incluyen.
  sql <<<"INSERT INTO backup_worker (seen_at) VALUES (now()) ON CONFLICT (id) DO UPDATE SET seen_at = now()"
}

loop() {
  trap 'exit 0' TERM INT
  log "Servicio de respaldos iniciado"
  while true; do
    "$0" tick || log "No se pudieron atender las solicitudes; se reintenta"
    sleep 10 & wait $!
  done
}

now() {
  local id
  lock
  reconcile
  id="$(sql -v origin="${1:-MANUAL}" <<<"INSERT INTO backups (origin, requested_by) VALUES (:'origin', 'servidor')
          ON CONFLICT DO NOTHING RETURNING id")"
  [ -n "$id" ] || fail "Ya hay un respaldo pendiente. Espera un momento y vuelve a intentarlo."
  create "$id" || exit 1
  sql -v id="$id" <<<"SELECT file_name FROM backups WHERE id = :'id'"
}

status() {
  sql <<'SQL'
SELECT 'worker_seconds=' || coalesce(extract(epoch FROM now() - seen_at)::bigint::text, '') FROM backup_worker;
SELECT 'daily_enabled=' || daily_enabled FROM backup_settings;
SELECT 'ready_hours=' || coalesce((extract(epoch FROM now() - max(finished_at)) / 3600)::bigint::text, '')
  FROM backups WHERE status = 'READY';
SELECT 'last_status=' || coalesce((SELECT status FROM backups WHERE status IN ('READY', 'FAILED')
  ORDER BY requested_at DESC LIMIT 1), '');
SELECT 'copied_hours=' || coalesce((extract(epoch FROM now() - max(copied_at)) / 3600)::bigint::text, '') FROM backups;
SELECT 'restore_requested=' || count(*) FROM restore_requests WHERE status = 'REQUESTED';
SQL
  echo "free_percent=$(df -P "$BACKUPS" | awk 'NR==2 {print 100 - $5}')"
}

# --- Copia externa -----------------------------------------------------------------------------------------

encrypt() {
  local file; file="$(archive "$1")"
  [ -n "${BACKUP_AGE_RECIPIENT:-}" ] || fail "Falta BACKUP_AGE_RECIPIENT en .env."
  age --encrypt --recipient "$BACKUP_AGE_RECIPIENT" "$file"
}

# La entrada trae la clave privada, una línea «---» y el archivo cifrado.
decrypt() {
  local line key=""
  while IFS= read -r line && [ "$line" != --- ]; do key+="${line%$'\r'}"$'\n'; done
  age --decrypt --identity <(printf '%s' "$key") || fail "La clave no abre ese archivo, o el archivo está dañado."
}

# --- Restaurar ---------------------------------------------------------------------------------------------

receive() {
  [[ "$1" =~ ^$NAME$ ]] || fail "El archivo debe conservar su nombre original: saludplena-FECHA-HORA-CÓDIGO.zip"
  lock
  cat > "$BACKUPS/.receiving"
  if [ -f "$BACKUPS/$1" ]; then
    cmp -s "$BACKUPS/.receiving" "$BACKUPS/$1" || { rm -f "$BACKUPS/.receiving"; fail "En el servidor hay otro respaldo con ese nombre."; }
    rm -f "$BACKUPS/.receiving"
  else
    check "$BACKUPS/.receiving" "$WORK/receive"
    rm -rf "$WORK/receive"
    mv "$BACKUPS/.receiving" "$BACKUPS/$1"
  fi
}

# Comprueba y extrae. Solo admite los archivos que crea build, y todos deben coincidir con su huella.
check() {
  local file=$1 dir=$2 bytes
  rm -rf "$dir"; mkdir -p "$dir"
  unzip -tqq "$file" >/dev/null 2>&1 || fail "El archivo está dañado o no es un respaldo."
  unzip -Z1 "$file" | LC_ALL=C sort > "$dir/.names"
  [ -z "$(uniq -d "$dir/.names")" ] || fail "El archivo no es un respaldo de Salud Plena."
  ! grep -qvE '^(manifest\.json|SHA256SUMS|database\.dump|media/(private|public)/[0-9a-f]{32}/[0-9a-z]{1,20}\.[a-z]{3,4})$' \
    "$dir/.names" || fail "El archivo no es un respaldo de Salud Plena."
  bytes="$(unzip -Zt "$file" | awk '{print $3}')"
  [ "$(free_bytes)" -gt $((bytes * 2 + 209715200)) ] || fail "No hay espacio suficiente para extraer el respaldo."
  unzip -qq "$file" -d "$dir"
  (cd "$dir" && sha256sum --check --strict --quiet SHA256SUMS >/dev/null 2>&1) \
    || fail "El contenido no coincide con su código de verificación. El archivo está dañado o fue modificado."
  cmp -s <(grep -v '^SHA256SUMS$' "$dir/.names") <(cut -c67- "$dir/SHA256SUMS" | LC_ALL=C sort) \
    || fail "El contenido no coincide con su lista de archivos."
  as_migrator pg_restore --list "$dir/database.dump" >/dev/null 2>&1 || fail "El volcado de la base no se puede leer."
}

manifest() { sql -v m="$(cat "$WORK/restore/manifest.json")" <<<"SELECT :'m'::jsonb ->> '$1'"; }

prepare() {
  local dir="$WORK/restore" file different missing app_denied
  next() { as_superuser psql -XqAt -v ON_ERROR_STOP=1 -d "$NEXT" "$@"; }
  file="$(archive "$1")"
  lock
  check "$file" "$dir"
  log "Archivo correcto"

  [ "$(manifest format)" = 1 ] || fail "El formato de este respaldo no se reconoce."
  local installed; installed="$(sql <<<"SELECT max(version::integer) FROM flyway_schema_history WHERE success")"
  [ "$(manifest schemaVersion)" -le "$installed" ] \
    || fail "El respaldo es de una versión más nueva (esquema $(manifest schemaVersion)) que la instalada ($installed). Actualiza la aplicación primero."

  discard_next
  admin_sql <<SQL
CREATE DATABASE $NEXT OWNER $MIGRATOR ENCODING 'UTF8' LC_COLLATE 'C.UTF-8' LC_CTYPE 'C.UTF-8' TEMPLATE template0;
REVOKE ALL ON DATABASE $NEXT FROM PUBLIC;
GRANT CONNECT ON DATABASE $NEXT TO $APP;
SQL
  as_migrator pg_restore -d "$NEXT" --no-owner --exit-on-error --single-transaction "$dir/database.dump" \
    || fail "La base de datos no se pudo restaurar."
  next <<<"ANALYZE"
  log "Base restaurada aparte, en $NEXT"

  different="$(next -v m="$(cat "$dir/manifest.json")" <<<"SELECT string_agg(coalesce(a.key, b.key), ', ')
      FROM jsonb_each(:'m'::jsonb -> 'rows') a FULL JOIN jsonb_each(($row_counts)) b ON a.key = b.key
     WHERE a.value IS DISTINCT FROM b.value")"
  [ -z "$different" ] || fail "La cantidad de filas no coincide en: $different"
  next <<<"$media_expected" | match_media "$dir/media" "$dir/.found" "$dir/.missing"
  missing="$(wc -l < "$dir/.missing")"
  [ "$missing" = "$(manifest missingMedia)" ] || fail "Faltan $missing imágenes que la base necesita."
  app_denied="$(next <<<"SELECT count(*) FROM pg_class WHERE relkind = 'r' AND relnamespace = 'public'::regnamespace
      AND NOT has_table_privilege('$APP', oid, 'SELECT') OR has_schema_privilege('$APP', 'public', 'CREATE')
      AND relname = 'app_info'")"
  [ "$app_denied" = 0 ] || fail "Los permisos de la base no son los esperados."

  next -v m="$(cat "$dir/manifest.json")" <<'SQL'
SELECT 'Respaldo del ' || to_char((:'m'::jsonb ->> 'createdAt')::timestamptz AT TIME ZONE 'America/La_Paz', 'DD/MM/YYYY HH24:MI')
    || ', versión ' || (:'m'::jsonb ->> 'appVersion') || ', esquema ' || (:'m'::jsonb ->> 'schemaVersion');
SELECT 'Contiene ' || (SELECT count(*) FROM products) || ' productos, ' || (SELECT count(*) FROM orders) || ' pedidos, '
    || (SELECT count(*) FROM customers) || ' clientes, ' || (SELECT count(*) FROM users) || ' usuarios del panel y '
    || (:'m'::jsonb ->> 'mediaFiles') || ' archivos de imágenes';
SQL
}

exists() { [ -n "$(admin_sql <<<"SELECT 1 FROM pg_database WHERE datname = '$1'")" ]; }
# Las conexiones abiertas impiden renombrar una base: se cierran y no se admiten otras mientras tanto.
rename() {
  admin_sql <<SQL
ALTER DATABASE $1 ALLOW_CONNECTIONS false;
SELECT count(pg_terminate_backend(pid, 5000)) FROM pg_stat_activity WHERE datname = '$1' \g /dev/null
ALTER DATABASE $1 RENAME TO $2;
ALTER DATABASE $2 ALLOW_CONNECTIONS true;
SQL
}
discard_next() { as_superuser dropdb --if-exists --force --maintenance-db=postgres "$NEXT" 2>/dev/null; }

swap() {
  lock
  exists "$NEXT" && [ -d "$WORK/restore" ] || fail "Primero hay que preparar la restauración."
  # Las claves de las imágenes son aleatorias y su contenido no cambia: se añaden sin tocar las demás.
  if [ -d "$WORK/restore/media" ]; then
    cp -R --no-clobber --no-preserve=mode "$WORK/restore/media/." "$MEDIA/"
    chmod -R u=rwX,go=rX "$MEDIA/public" "$MEDIA/private"
  fi
  as_superuser dropdb --if-exists --force --maintenance-db=postgres "$PREVIOUS"
  rename "$LIVE" "$PREVIOUS"
  rename "$NEXT" "$LIVE"
  rm -rf "$WORK/restore"
  log "Base restaurada en uso; la anterior queda en $PREVIOUS"
}

finish() {
  archive "$1" >/dev/null
  lock
  sql <<<"TRUNCATE backups, restore_requests"
  as_migrator pg_dump -d "$PREVIOUS" --data-only --table=public.backups --table=public.restore_requests | sql -o /dev/null
  reconcile
  sql -v name="$1" <<'SQL'
UPDATE restore_requests SET status = 'DONE', finished_at = now()
 WHERE status = 'REQUESTED' AND backup_id = (SELECT id FROM backups WHERE file_name = :'name');
INSERT INTO audit_logs (actor_type, action, resource_type, resource_id, changes)
SELECT 'SYSTEM', 'backup.restored', 'backup', id::text, jsonb_build_object('fileName', file_name)
  FROM backups WHERE file_name = :'name';
SQL
}

undo() {
  lock
  exists "$PREVIOUS" || fail "No hay una base anterior a la que volver."
  discard_next
  rename "$LIVE" "$NEXT"
  rename "$PREVIOUS" "$LIVE"
  log "Se volvió a la base anterior; la restaurada queda en $NEXT"
}

mkdir -p "$BACKUPS" "$WORK"
ORDER="${1:-loop}"; shift || true
case "$ORDER" in
  loop | tick | now | build | status | rotate | encrypt | decrypt | receive | prepare | swap | finish | undo) "$ORDER" "$@" ;;
  verify) lock; check "$(archive "$1")" "$WORK/verify"; rm -rf "$WORK/verify"; echo "El respaldo está completo." ;;
  requested) sql <<<"SELECT file_name FROM restore_requests r JOIN backups b ON b.id = r.backup_id WHERE r.status = 'REQUESTED'" ;;
  pending-copies) sql <<<"SELECT file_name FROM backups WHERE status = 'READY' AND copied_at IS NULL ORDER BY requested_at" ;;
  mark-copied) archive "$1" >/dev/null; sql -v name="$1" <<<"UPDATE backups SET copied_at = now() WHERE file_name = :'name'" ;;
  discard) lock; discard_next; rm -rf "$WORK/restore" ;;
  drop-previous) lock; as_superuser dropdb --if-exists --force --maintenance-db=postgres "$PREVIOUS" ;;
  *) echo "Orden desconocida: $ORDER" >&2; exit 2 ;;
esac
