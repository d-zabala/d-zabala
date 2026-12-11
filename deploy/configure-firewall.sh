#!/usr/bin/env bash
set -Eeuo pipefail

role="${1:-}"
frontend_ip="${2:-192.168.235.10}"
backend_ip="${3:-192.168.235.11}"

sudo ufw --force reset
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH

case "$role" in
  frontend)
    sudo ufw allow 8090/tcp
    ;;
  backend)
    sudo ufw allow from "$frontend_ip" to any port 3000 proto tcp
    sudo ufw allow from "$frontend_ip" to any port 3001 proto tcp
    ;;
  database)
    sudo ufw allow from "$backend_ip" to any port 3306 proto tcp
    ;;
  *)
    echo "Uso: $0 <frontend|backend|database> [frontend_ip] [backend_ip]" >&2
    exit 1
    ;;
esac

sudo ufw --force enable
sudo ufw status verbose
