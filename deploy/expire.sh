#!/bin/sh
# Временный стенд: после даты из EXPIRES снимает сайт с публикации.
# Ставится в crontab пользователя deploy:
#   20 4 * * * /home/deploy/ufa-guide/deploy/expire.sh >> /home/deploy/ufa-guide/expire.log 2>&1
set -eu
cd /home/deploy/ufa-guide
EXPIRES=$(cat deploy/EXPIRES)
TODAY=$(date +%F)
if [ "$TODAY" \< "$EXPIRES" ]; then
  exit 0
fi
echo "$(date -Is) срок стенда истёк ($EXPIRES), снимаем"
rm -f /opt/edge/sites/ufa.caddy
docker exec bers-caddy-1 caddy reload --config /etc/caddy/Caddyfile || true
docker compose -f deploy/compose.server.yaml down
docker image rm ufa-web:current || true
# сам себя убираем из crontab, чтобы не запускаться каждый день
crontab -l | grep -v "ufa-guide/deploy/expire.sh" | crontab -
echo "$(date -Is) стенд снят"
