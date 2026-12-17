"""Append-only event snapshots. One authenticated partition, up to two versions."""
from functools import cache
import json
import os
import secrets
import time
import zlib


@cache
def database():
    import boto3
    from botocore.config import Config

    config = Config(connect_timeout=2, read_timeout=3, retries={"total_max_attempts": 2})
    if os.environ.get("AWS_SAM_LOCAL") == "true":
        # Never connect a local invocation to the user's AWS project.
        return boto3.client("dynamodb", endpoint_url="http://mehfil-dynamo:8000",
                            region_name="ap-southeast-2", config=config,
                            aws_access_key_id=secrets.token_hex(10),
                            aws_secret_access_key=secrets.token_hex(20)), "MehfilLocal"
    return boto3.client("dynamodb", config=config), os.environ["EVENTS_TABLE"]


def history(event_id):
    db, table = database()
    result = db.query(TableName=table, ConsistentRead=True, Limit=2,
                      KeyConditionExpression="event_id = :id",
                      ExpressionAttributeValues={":id": {"S": event_id}})
    return [json.loads(zlib.decompress(item["snapshot"]["B"])) for item in result["Items"]
            if int(item["expires_at"]["N"]) > time.time()]


def append(event_id, snapshot):
    db, table = database()
    payload = zlib.compress(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")).encode())
    if len(payload) > 380 * 1024:
        raise ValueError("This plan is too large to save. Shorten names or reduce the list.")
    try:
        db.put_item(TableName=table, Item={
            "event_id": {"S": event_id}, "version": {"N": str(snapshot["plan"]["version"])},
            "expires_at": {"N": str(snapshot["expires_at"])}, "snapshot": {"B": payload}
        }, ConditionExpression="attribute_not_exists(event_id)")
        return True
    except db.exceptions.ConditionalCheckFailedException:
        return False
