"""A successful import publishes v1. Confirming the pending guests publishes v2 once."""
import hashlib
import json
from pathlib import Path
import re
import secrets
import time

from guest_csv import read_csv, LIMIT
from worker import run_solver
import store

WEDDING = json.loads(Path(__file__).with_name("data").joinpath("wedding-400.json").read_text())
LIFETIME = 24 * 60 * 60


def event_id(token):
    return hashlib.sha256(token.encode()).hexdigest()[:32]


def body(event):
    raw = event.get("body") or "{}"
    if event.get("isBase64Encoded") or len(raw) > 2 * LIMIT:
        raise ValueError("Send JSON with a UTF-8 CSV up to 128 KB.")
    data = json.loads(raw)
    if not isinstance(data, dict):
        raise ValueError("Send a JSON object.")
    return data


def save(key, source, guests, pairs, tables, versions, token=None):
    people = [g for g in guests if versions or not g.get("late")]
    ids = {g["id"] for g in people}
    active = [[a,b] for a,b in pairs if a in ids and b in ids]
    previous = versions[0]["plan"]["assignments"] if versions else None
    result = run_solver(people, tables, active, previous)
    if not result["assignments"]:
        return (422 if result["status"] == "INFEASIBLE" else 503), result
    now = int(time.time())
    result.update(guests=people, tables=tables, never_together=active, version=len(versions)+1,
                  created_at=now, late_count=len(guests)-len(people))
    snapshot = {"source":source, "plan":result,
                "expires_at":versions[0]["expires_at"] if versions else now + LIFETIME}
    if not versions:
        snapshot["pending"] = [g for g in guests if g.get("late")]
        snapshot["pairs"] = pairs
    if store.append(key, snapshot):
        versions = [*versions, snapshot]
    elif versions:
        # A simultaneous RSVP saved v2 first. Return the actual winner.
        versions = store.history(key)
    else:
        return 409, {"error": "Please retry with a new event."}
    return present(key, versions, token)


def present(key, versions, token=None):
    if not versions or versions[0]["expires_at"] <= time.time():
        return 404, {"error":"This event has expired or is unavailable."}
    data = {"event_id":key, "source":versions[0]["source"], "expires_at":versions[0]["expires_at"],
            "plans":[v["plan"] for v in versions]}
    if token:
        data["token"] = token
    return 200, data


def handle(event, base, late):
    route = event.get("routeKey")
    if route == "POST /events":
        data = body(event)
        token = secrets.token_hex(32)
        if data == {"sample":"mini"}:
            guests = base["guests"] + [dict(g, late=True) for g in late["guests"]]
            return save(event_id(token), "mini", guests, base["never_together"] + late["never_together"],
                        base["tables"], [], token)
        if data == {"sample":"wedding"}:
            guests, pairs = WEDDING["guests"], WEDDING["never_together"]
        elif set(data) == {"csv"}:
            guests, pairs = read_csv(data["csv"])
        else:
            raise ValueError("Choose the wedding or mini sample, or supply a CSV.")
        return save(event_id(token), data.get("sample","csv"), guests, pairs, WEDDING["tables"], [], token)

    if route not in ("GET /events/{id}/plans", "POST /events/{id}/rsvp"):
        return 404, {"error":"Unknown route."}
    key = event.get("pathParameters", {}).get("id", "")
    headers = {k.lower():v for k,v in (event.get("headers") or {}).items()}
    auth = re.fullmatch(r"Bearer ([a-f0-9]{64})", headers.get("authorization",""))
    if not auth or not re.fullmatch(r"[a-f0-9]{32}", key) or not secrets.compare_digest(
            event_id(auth[1]), key):
        return 403, {"error":"Reopen this event in its original browser tab."}
    versions = store.history(key)
    if route.startswith("GET") or len(versions) != 1:
        return present(key, versions)
    if body(event):
        raise ValueError("RSVP uses the pending guest list saved with this event.")
    first = versions[0]
    if not first["pending"]:
        return 409, {"error":"There are no pending guests for this event."}
    return save(key, first["source"], first["plan"]["guests"] + first["pending"],
                first["pairs"], first["plan"]["tables"], versions)
