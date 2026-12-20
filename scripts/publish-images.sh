#!/usr/bin/env bash
# Publica en el registro las imágenes ya construidas y escribe release.yaml. Solo lo usa la CI (release.yml).
#   TOKEN=… bash scripts/publish-images.sh v1.0.0
set -euo pipefail
cd "$(dirname "$0")/.."
# shellcheck source=scripts/lib.sh
. scripts/lib.sh
[ "${GITHUB_ACTIONS:-}" = true ] || die "Las imágenes solo se publican desde GitHub Actions."
version="${1:?Falta la versión}"
registry="ghcr.io/${GITHUB_REPOSITORY_OWNER,,}"
printf '%s' "$TOKEN" | docker login ghcr.io -u "$GITHUB_ACTOR" --password-stdin >/dev/null

declare -A pinned
for name in backend storefront admin ops; do
  remote="$registry/salud-plena-$name:$version"
  docker tag "saludplena/$name:$version" "$remote"
  docker push --quiet "$remote" >/dev/null
  pinned[$name]="$(docker image inspect --format '{{join .RepoDigests "\n"}}' "$remote" | grep "^$registry/salud-plena-$name@sha256:" | head -1)"
  [ -n "${pinned[$name]}" ] || die "No se obtuvo el digest de $name."
done
docker logout ghcr.io >/dev/null

schema="$(find backend/src/main/resources/db/migration -name 'V*.sql' | sed -E 's/.*V([0-9]+)__.*/\1/' | sort -n | tail -1)"
cat > release.yaml <<YAML
# Salud Plena $version. Generado por la CI: no editar.
x-release:
  version: $version
  commit: $GITHUB_SHA
  schema: $schema
services:
  migration:
    image: ${pinned[backend]}
  backend:
    image: ${pinned[backend]}
  storefront:
    image: ${pinned[storefront]}
  admin:
    image: ${pinned[admin]}
  ops:
    image: ${pinned[ops]}
  restore:
    image: ${pinned[ops]}
YAML
cat release.yaml
