#!/usr/bin/env bash
set -Eeuo pipefail

role="${1:-}"
if [[ "$role" != "frontend" && "$role" != "backend" && "$role" != "database" ]]; then
  echo "Uso: $0 <frontend|backend|database>" >&2
  exit 1
fi

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
role_dir="$script_dir/$role"

if [[ ! -f "$role_dir/.env" ]]; then
  echo "Falta $role_dir/.env. Copia .env.example y cambia las credenciales." >&2
  exit 1
fi

"$script_dir/install-docker.sh"
cd "$role_dir"
docker compose --env-file .env up -d --build
docker compose ps
