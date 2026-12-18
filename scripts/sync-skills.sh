#!/usr/bin/env bash
# .claude/skills es la fuente canónica de las Skills del proyecto; .agents/skills (Codex) es una copia.
# Ejecutar después de editar cualquier Skill para que ambos agentes sigan las mismas reglas.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .agents/skills
for dir in .claude/skills/*/; do
  name="$(basename "$dir")"
  mkdir -p ".agents/skills/$name"
  cp "$dir/SKILL.md" ".agents/skills/$name/SKILL.md"
  echo "  sincronizada $name"
done
