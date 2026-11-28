#!/usr/bin/env bash
# Выкладка «Где в Уфе» на сервер рядом с Bers Drop (так же, как Outwork и Пилот: общий Caddy, сеть bers-edge).
# Образ собирается на этом компьютере, чтобы сборка не отнимала память у соседних сервисов на сервере.
# Запуск из корня проекта:  bash deploy/deploy.sh
set -euo pipefail

HOST="${DEPLOY_HOST:-deploy@195.208.122.252}"
KEY="${DEPLOY_KEY:-$HOME/.ssh/bers_deploy}"
SITE_URL="${SITE_URL:-https://where-in-ufa.ru}"
SSH=(ssh -i "$KEY" -o IdentitiesOnly=yes -o BatchMode=yes "$HOST")

echo "→ сборка образа (SITE_URL=$SITE_URL)"
docker build --build-arg SITE_URL="$SITE_URL" -t ufa-web:current .

echo "→ перенос образа на сервер"
docker save ufa-web:current | gzip -1 | "${SSH[@]}" 'gunzip | docker load'

echo "→ настройки"
"${SSH[@]}" 'mkdir -p ~/ufa-guide/deploy'
scp -i "$KEY" -o IdentitiesOnly=yes deploy/compose.server.yaml deploy/ufa.caddy deploy/expire.sh deploy/EXPIRES "$HOST":ufa-guide/deploy/
"${SSH[@]}" 'set -e
  cd ~/ufa-guide/deploy && sed -i "s/\r$//" *.sh *.yaml *.caddy EXPIRES && chmod +x expire.sh
  cd ~/ufa-guide && docker compose -f deploy/compose.server.yaml up -d --remove-orphans
  cp ~/ufa-guide/deploy/ufa.caddy /opt/edge/sites/ufa.caddy
  docker exec bers-caddy-1 caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
  docker exec bers-caddy-1 caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
  docker image prune -f >/dev/null
  docker ps --filter name=ufa-web --format "{{.Names}}: {{.Status}}"'
echo "✓ готово: $SITE_URL"
