#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "${ROOT_DIR}"

if [[ ! -f ".env" ]]; then
  echo ".env not found."
  echo "Create it from deploy/.env.ec2.example and set real values."
  exit 1
fi

set -a
source .env
set +a

DOMAIN_VALUE="${DOMAIN:-localhost}"

docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps

echo "Waiting for API health check..."
for _ in {1..20}; do
  if curl -fsS -H "Host: ${DOMAIN_VALUE}" http://127.0.0.1/api/healthz >/dev/null 2>&1; then
    echo "Health check passed."
    exit 0
  fi
  sleep 3
done

echo "Health check failed. Recent logs:"
docker compose -f docker-compose.prod.yml logs --tail=120 backend frontend caddy
exit 1
