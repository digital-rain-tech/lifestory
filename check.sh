#!/bin/sh
# Run this before installing packages. It never starts a service or opens an album.
set -u
cd "$(dirname "$0")" || exit 1
errors=0
problem() {
    printf '  Check: %s\n' "$1" >&2
    errors=1
}

if [ "$(id -u)" = 0 ]; then
    problem "Use an ordinary user account. PostgreSQL will refuse to start as root."
fi

node_version=$(node --version 2>/dev/null || true)
if [ -n "$node_version" ] && node -e 'var v=process.versions.node.split(".").map(Number);process.exit(v[0]>22||(v[0]===22&&v[1]>=18)?0:1)' 2>/dev/null; then
    printf '  Node.js %s\n' "$node_version"
else
    problem "Install Node.js 22.18 or newer. Found ${node_version:-no Node.js on PATH}."
fi

pnpm_version=$(pnpm --version 2>/dev/null || true)
if [ "$pnpm_version" = 10.34.5 ]; then
    printf '  pnpm %s\n' "$pnpm_version"
else
    problem "Use pnpm 10.34.5 with the selected Node.js. Found ${pnpm_version:-no working pnpm on PATH}."
fi

pg_issue=0
for program in initdb pg_ctl postgres psql; do
    info=$("$program" --version 2>/dev/null || true)
    case "$info" in
        *"(PostgreSQL) 17."*) printf '  %s\n' "$info" ;;
        *) problem "Use PostgreSQL 17 for $program. Found ${info:-no working $program on PATH}."; pg_issue=1 ;;
    esac
done
if [ "$pg_issue" = 1 ] && [ -d /usr/lib/postgresql/17/bin ]; then
    printf '%s\n' '  Try  export PATH="/usr/lib/postgresql/17/bin:$PATH"' >&2
fi

if [ ! -f manage.mjs ] || [ ! -f web/pnpm-lock.yaml ] || [ ! -f SOURCE_FILES.json ]; then
    problem "Extract the entire LifeStory source archive before setup."
fi
for file in web/.env web/.env.*; do
    if [ -e "$file" ] || [ -L "$file" ]; then
        problem "Keep environment files outside web/ for this installation."
        break
    fi
done
if [ "$errors" -ne 0 ]; then
    printf '%s\n' 'Review README.md or UBUNTU.md and run sh check.sh again.' >&2
    exit 1
fi
printf '%s\n' 'Prerequisites found. Follow README.md to install and build LifeStory.'
