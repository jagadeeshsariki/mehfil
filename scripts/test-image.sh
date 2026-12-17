#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/docker-env.sh
docker run --rm --network none --entrypoint python \
  --volume "$PWD/tests:/opt/validation:ro" \
  --volume "$PWD/frontend/public:/opt/frontend/public:ro" \
  solver:py313-arm64 -m unittest discover -s /opt/validation -v
