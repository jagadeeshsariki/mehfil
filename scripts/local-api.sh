#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/docker-env.sh
sam build --template-file template.yaml
./scripts/local-db.sh
exec sam local start-api --docker-network mehfil-local --warm-containers LAZY --skip-pull-image --port 3000
