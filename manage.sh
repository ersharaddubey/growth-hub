#!/usr/bin/env bash
# Growth Hub — Central manager for all 4 social tools
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PACKAGES_DIR="$ROOT/packages"

declare -A REPOS=(
  ["brightbean-studio"]="https://github.com/brightbeanxyz/brightbean-studio.git"
  ["mixpost"]="https://github.com/inovector/mixpost.git"
  ["postiz-app"]="https://github.com/gitroomhq/postiz-app.git"
  ["queuezen"]="https://github.com/epifive/queuezen.git"
)

declare -A START_CMDS=(
  ["brightbean-studio"]="cd packages/brightbean-studio && (test -d venv || python -m venv venv) && source venv/bin/activate && pip install -r requirements.txt -q && python manage.py runserver 0.0.0.0:8001"
  ["mixpost"]="cd packages/mixpost && echo 'Mixpost: see README for Laravel setup (composer + npm). Typical: composer install && php artisan serve --port=8002'"
  ["postiz-app"]="cd packages/postiz-app && echo 'Postiz: see README. Typical: pnpm install && pnpm run dev'"
  ["queuezen"]="cd packages/queuezen/app 2>/dev/null || cd app; npm install && npm run dev"
)

usage() {
  cat <<EOF
Growth Hub Central Manager

Usage: ./manage.sh <command> [name]

Commands:
  init              Clone / update all 4 packages (shallow, no history bloat)
  status            Show status of each package
  list              List available tools
  start <name>      Start a tool (brightbean-studio | mixpost | postiz-app | queuezen)
  update            Pull latest on all existing packages
  help              Show this help

Examples:
  ./manage.sh init
  ./manage.sh start queuezen
  ./manage.sh status
EOF
}

init_packages() {
  mkdir -p "$PACKAGES_DIR"
  for name in "${!REPOS[@]}"; do
    target="$PACKAGES_DIR/$name"
    url="${REPOS[$name]}"
    if [ -d "$target/.git" ]; then
      echo "→ Updating $name ..."
      git -C "$target" pull --ff-only || git -C "$target" fetch --depth 1 origin && git -C "$target" reset --hard origin/HEAD
    else
      echo "→ Cloning $name (shallow, history stripped for merge) ..."
      rm -rf "$target"
      git clone --depth 1 --single-branch "$url" "$target"
      # Remove nested .git so it becomes part of parent repo (true merge, no submodule record)
      rm -rf "$target/.git"
      echo "  ✓ $name merged (git history removed)"
    fi
  done
  echo ""
  echo "Done. Packages are under packages/ (git history of sources deleted)."
  echo "Ab parent repo me commit karo: git add packages/ && git commit -m 'merge: vendor 4 social tools'"
}

status_packages() {
  echo "Package status:"
  echo "---------------"
  for name in brightbean-studio mixpost postiz-app queuezen; do
    target="$PACKAGES_DIR/$name"
    if [ -d "$target" ]; then
      files=$(find "$target" -type f 2>/dev/null | wc -l)
      echo "  ✓ $name  ($files files)"
    else
      echo "  ✗ $name  (missing — run ./manage.sh init)"
    fi
  done
}

start_tool() {
  local name="${1:-}"
  if [ -z "$name" ]; then
    echo "Error: name required. Use: brightbean-studio | mixpost | postiz-app | queuezen"
    exit 1
  fi
  if [ -z "${START_CMDS[$name]+x}" ]; then
    echo "Unknown tool: $name"
    exit 1
  fi
  if [ ! -d "$PACKAGES_DIR/$name" ] && [ "$name" != "queuezen" ]; then
    echo "Package $name not found. Run: ./manage.sh init"
    exit 1
  fi
  echo "Starting $name ..."
  eval "${START_CMDS[$name]}"
}

update_packages() {
  for name in "${!REPOS[@]}"; do
    target="$PACKAGES_DIR/$name"
    if [ -d "$target/.git" ]; then
      echo "→ $name"
      git -C "$target" pull --ff-only || true
    else
      echo "  $name has no .git (already vendored). Re-run init to refresh from source."
    fi
  done
}

list_tools() {
  echo "Available tools:"
  for name in brightbean-studio mixpost postiz-app queuezen; do
    echo "  - $name"
  done
}

cmd="${1:-help}"
case "$cmd" in
  init)   init_packages ;;
  status) status_packages ;;
  list)   list_tools ;;
  start)  start_tool "${2:-}" ;;
  update) update_packages ;;
  help|--help|-h) usage ;;
  *) echo "Unknown command: $cmd"; usage; exit 1 ;;
esac
