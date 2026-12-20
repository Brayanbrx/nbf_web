#!/usr/bin/env bash
# Despliega una versión publicada. Se ejecuta en el servidor.
#
#   bash scripts/deploy.sh prod release.yaml   despliega las imágenes de ese archivo (lo genera la CI)
#   bash scripts/deploy.sh prod --rollback     vuelve a la versión anterior
#
# Respalda antes de tocar nada, aplica las migraciones, comprueba el sitio y, si algo falla, vuelve solo a la
# versión anterior. Volver cambia las imágenes, no la base: por eso cada migración debe funcionar también con
# la versión anterior del backend (docs/BACKUP_RECOVERY.md).
set -euo pipefail
cd "$(dirname "$0")/.."
# shellcheck source=scripts/lib.sh
. scripts/lib.sh
select_environment "${1:-}"
case "$ENVIRONMENT" in prod | staging | rehearsal) ;; *) die "Solo se despliega en prod o staging." ;; esac

current="release-$ENVIRONMENT.yaml"
previous=".state/release-$ENVIRONMENT-previous.yaml"
mkdir -p .state
version() { sed -n 's/^  version: //p' "$1"; }

start() {
  select_environment "$ENVIRONMENT"
  # El servicio restore solo se usa en una restauración, pero su imagen debe estar ya en el servidor.
  [ "$ENVIRONMENT" = rehearsal ] || compose --profile restore pull --quiet || return 1
  compose up -d --wait --remove-orphans || return 1
  # La configuración del gateway se monta como archivo: solo la vuelve a leer al recrearse.
  compose up -d --wait --no-deps --force-recreate gateway || return 1
  smoke
}

# Con el gateway de este servidor, sin pasar por Cloudflare.
smoke() {
  local domain port path code
  domain="$(setting SITE_DOMAIN)"; port="${HTTPS_PORT:-443}"
  for path in /api/v1/public/system/health / /productos /admin/ /sitemap.xml; do
    code="$(curl -ksS -m 20 --retry 5 --retry-delay 2 --retry-all-errors -o .state/response -w '%{http_code}' \
      --resolve "$domain:$port:127.0.0.1" "https://$domain:$port$path")" || code="sin respuesta"
    [ "$code" = 200 ] || { echo "  $path: $code" >&2; return 1; }
  done
  echo "  ok API, tienda, catálogo, panel y sitemap responden"
}

if [ "${2:-}" = --rollback ]; then
  [ -f "$previous" ] || die "No hay una versión anterior guardada."
  step "Volviendo a $(version "$previous")"
  cp "$current" "$current.tmp"; cp "$previous" "$current"; mv "$current.tmp" "$previous"
  start || die "La versión anterior tampoco responde. Sigue docs/BACKUP_RECOVERY.md."
  step "En marcha: $(version "$current")"
  exit 0
fi

release="${2:-}"
[ -f "$release" ] || die "Indica el archivo de la versión (release.yaml)."
[ -n "$(version "$release")" ] || die "$release no dice qué versión es."
if [ "$ENVIRONMENT" != rehearsal ] && grep -E '^ +image:' "$release" | grep -qvE '@sha256:[0-9a-f]{64}$'; then
  die "Todas las imágenes deben ir fijadas por digest (@sha256:…)."
fi

if [ -f "$current" ]; then
  step "Respaldo antes de desplegar"
  ops now MANUAL
  cp "$current" "$previous"
fi
step "Desplegando $(version "$release")"
cp "$release" "$current"
if start; then
  step "En marcha: $(version "$current")"
  exit 0
fi
echo "La versión nueva no funciona." >&2
compose logs --tail 40 migration backend storefront >&2 || true
[ -f "$previous" ] || die "Es el primer despliegue: corrige el problema y vuelve a intentar."
step "Volviendo a $(version "$previous")"
cp "$previous" "$current"
start || die "La versión anterior tampoco responde. Sigue docs/BACKUP_RECOVERY.md."
die "Se volvió a $(version "$current"). El sitio funciona con esa versión."
