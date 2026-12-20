#!/usr/bin/env bash
# Respaldos desde el servidor. El diario lo crea solo el servicio ops, con los horarios del panel.
#
#   bash scripts/backup.sh prod now            crea uno ahora y lo envía fuera
#   bash scripts/backup.sh prod copy           envía fuera los que falten (lo ejecuta un temporizador)
#   bash scripts/backup.sh prod drop-previous  borra la base que quedó de la última restauración
#
# La copia externa se cifra antes de salir con la clave pública BACKUP_AGE_RECIPIENT. La privada no está en
# el servidor. BACKUP_UPLOAD_COMMAND recibe la ruta del archivo cifrado; con rclone, por ejemplo:
#   BACKUP_UPLOAD_COMMAND='rclone copy "$1" externo:saludplena'
set -euo pipefail
cd "$(dirname "$0")/.."
# shellcheck source=scripts/lib.sh
. scripts/lib.sh
select_environment "${1:-}"

copy() {
  local command recipient pending name folder
  recipient="$(setting BACKUP_AGE_RECIPIENT)"
  command="$(setting BACKUP_UPLOAD_COMMAND)"
  if [ -z "$recipient" ] || [ -z "$command" ]; then
    echo "La copia externa no está configurada (BACKUP_AGE_RECIPIENT y BACKUP_UPLOAD_COMMAND en .env)." >&2
    return 3
  fi
  pending="$(ops pending-copies)"
  [ -n "$pending" ] || { echo "No hay copias pendientes."; return 0; }
  folder="$(mktemp -d)"
  # shellcheck disable=SC2064
  trap "rm -rf '$folder'" EXIT
  while read -r name; do
    echo "Enviando $name.age"
    compose exec -T ops ops encrypt "$name" < /dev/null > "$folder/$name.age"
    bash -c "$command" envio "$folder/$name.age" < /dev/null
    ops mark-copied "$name" < /dev/null
    rm -f "$folder/$name.age"
  done <<< "$pending"
}

case "${2:-}" in
  now)
    ops now MANUAL
    copy || [ $? -eq 3 ]
    ;;
  copy) copy ;;
  drop-previous) compose --profile restore run --rm -T --no-deps restore drop-previous ;;
  *) die "Uso: scripts/backup.sh ENTORNO now|copy|drop-previous" ;;
esac
