#!/usr/bin/env bash
# Restaura un respaldo. Se ejecuta en el servidor: el panel solo puede pedirlo.
#
#   bash scripts/restore.sh prod saludplena-20270105-063000-1a2b3c4d.zip   uno guardado en el servidor
#   bash scripts/restore.sh prod /ruta/al/respaldo.zip                     uno traído de otro equipo
#   bash scripts/restore.sh prod /ruta/al/respaldo.zip.age --key clave.txt la copia externa cifrada
#   bash scripts/restore.sh prod --requested                               el que se pidió en el panel
#   bash scripts/restore.sh prod ARCHIVO --check                           solo comprueba; no cambia el sitio
#   bash scripts/restore.sh prod --undo                                    vuelve a los datos anteriores
#
# Primero restaura en una base aparte y la comprueba, con el sitio en marcha. Solo después pide confirmar,
# respalda lo actual, detiene la tienda unos segundos y cambia una base por la otra.
set -euo pipefail
cd "$(dirname "$0")/.."
# shellcheck source=scripts/lib.sh
. scripts/lib.sh
select_environment "${1:-}"; shift

source_file="" key="" mode=restore yes=no
while [ $# -gt 0 ]; do
  case "$1" in
    --check) mode=check ;;
    --undo) mode=undo ;;
    --requested) source_file="$(ops requested)"; [ -n "$source_file" ] || die "No hay ninguna restauración pedida en el panel." ;;
    --key) key="${2:?Falta el archivo de la clave}"; shift ;;
    --yes) yes=yes ;;
    -*) die "Opción desconocida: $1" ;;
    *) source_file="$1" ;;
  esac
  shift
done

restore() { compose --profile restore run --rm -T --no-deps --quiet-pull restore "$@"; }
confirm() {
  [ "$yes" = no ] || return 0
  local answer
  read -r -p "$1 Escribe $2 para continuar: " answer
  [ "$answer" = "$2" ] || die "Cancelado. No se cambió nada."
}
stop_site() { compose stop backend storefront ops >/dev/null 2>&1; }
# El simulacro solo levanta una parte.
# shellcheck disable=SC2086
start_site() { compose up -d --wait ${RESTORE_SERVICES:-} >/dev/null 2>&1; }

if [ "$mode" = undo ]; then
  confirm "Se perderá lo registrado desde la restauración." VOLVER
  stop_site
  restore undo
  start_site
  echo "Listo: la tienda usa otra vez los datos anteriores."
  exit 0
fi
[ -n "$source_file" ] || die "Indica el respaldo. Los disponibles están en el panel, en Respaldos."

started=$SECONDS
name="$(basename "$source_file")"
if [ "${name%.age}" != "$name" ]; then
  [ -f "$key" ] || die "Para una copia cifrada indica la clave privada con --key."
  name="${name%.age}"
  step "Descifrando y copiando $name"
  # La clave va delante del archivo, por la entrada: no queda en el servidor ni en la línea de comandos.
  { cat "$key"; echo; echo ---; cat "$source_file"; } | restore decrypt | restore receive "$name"
elif [ -f "$source_file" ]; then
  step "Copiando $name al servidor"
  restore receive "$name" < "$source_file"
fi

step "Restaurando en una base aparte y comprobando"
restore prepare "$name"
echo "  Comprobado en $((SECONDS - started)) s"
if [ "$mode" = check ]; then
  restore discard
  echo "El respaldo se puede restaurar. El sitio no cambió."
  exit 0
fi

confirm "Los datos actuales de $ENVIRONMENT se reemplazarán por los de ese respaldo." RESTAURAR

step "Respaldando lo actual"
compose exec -T ops ops now BEFORE_RESTORE

swapped=no
recover() {
  local code=$?
  trap - EXIT
  [ $code -ne 0 ] || return 0
  echo "La restauración falló." >&2
  [ "$swapped" = no ] || restore undo || echo "No se pudo volver solo: ejecuta scripts/restore.sh $ENVIRONMENT --undo" >&2
  start_site || true
  exit $code
}
trap recover EXIT

step "Cambiando los datos (la tienda se detiene)"
paused=$SECONDS
stop_site
restore swap
swapped=yes
compose run --rm -T --no-deps migration
restore finish "$name"
start_site
trap - EXIT

step "Listo"
echo "  Total: $((SECONDS - started)) s; la tienda estuvo detenida $((SECONDS - paused)) s."
echo "  Revisa productos, fotos y pedidos. Todos deben iniciar sesión otra vez."
echo "  Para volver atrás:            bash scripts/restore.sh $ENVIRONMENT --undo"
echo "  Cuando todo esté comprobado:  bash scripts/backup.sh $ENVIRONMENT drop-previous"
