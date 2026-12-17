#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/docker-env.sh
docker network inspect mehfil-local >/dev/null 2>&1 || docker network create mehfil-local
if ! docker inspect mehfil-dynamo >/dev/null 2>&1; then
  docker run -d --name mehfil-dynamo --network mehfil-local amazon/dynamodb-local:latest \
    -jar DynamoDBLocal.jar -sharedDb -inMemory -disableTelemetry
else
  docker start mehfil-dynamo >/dev/null
fi
docker run -i --rm --network mehfil-local --entrypoint python -e AWS_SAM_LOCAL=true solver:py313-arm64 - <<'PY'
from store import database
import time
db, name = database()
for attempt in range(10):
    try:
        db.create_table(TableName=name, BillingMode="PAY_PER_REQUEST",
            AttributeDefinitions=[dict(AttributeName="event_id",AttributeType="S"),
                                  dict(AttributeName="version",AttributeType="N")],
            KeySchema=[dict(AttributeName="event_id",KeyType="HASH"),
                       dict(AttributeName="version",KeyType="RANGE")])
        break
    except db.exceptions.ResourceInUseException:
        break
    except Exception:
        if attempt == 9:
            raise
        time.sleep(1)
print(name, db.describe_table(TableName=name)["Table"]["TableStatus"])
PY
