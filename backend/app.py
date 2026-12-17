"""Versioned weddings and the original stateless 20-person demo."""
import json
from pathlib import Path

import events
import smoke
from solver import solve, validate_plan

DATA = Path(__file__).with_name("data")
BASE = json.loads((DATA / "sample-20.json").read_text())
LATE = json.loads((DATA / "late-rsvp.json").read_text())


def response(code, data):
    return {"statusCode": code, "headers": {"Content-Type": "application/json",
            "Cache-Control": "no-store"}, "body": json.dumps(data)}


def handler(event, context):
    route = event.get("routeKey")
    if route == "GET /smoke":
        return smoke.handler(event, context)
    if route != "POST /solve":
        try:
            code, data = events.handle(event, BASE, LATE)
        except (ValueError, RecursionError) as exc:
            return response(400, {"error": str(exc)})
        except Exception as exc:
            # Do not log raw events, CSV contents, session tokens or SDK arguments.
            print(json.dumps({"route":route, "failure":type(exc).__name__}))
            return response(503, {"error":"Could not load or save the plan. Please retry."})
        if code == 200:
            plan = data["plans"][-1]
            print(json.dumps({"route":route, "version":plan["version"], "status":plan["status"],
                              "guest_count":len(plan["guests"]), "moves":len(plan["moved_guests"]),
                              "elapsed_ms":plan["metrics"]["elapsed_ms"]}))
        return response(code, data)
    try:
        raw = event.get("body") or "{}"
        if event.get("isBase64Encoded") or len(raw) > 4096:
            return response(400, {"error": "Send a small JSON object."})
        data = json.loads(raw)
        if not isinstance(data, dict) or set(data) - {"late", "previous"}:
            raise ValueError("Use only late and previous.")
        late = data.get("late", False)
        if not isinstance(late, bool) or late != ("previous" in data):
            raise ValueError("For a late RSVP, set late to true and supply the previous plan.")
        previous = data.get("previous")
        if late:
            validate_plan(BASE["guests"], BASE["tables"], BASE["never_together"], previous)
    except (ValueError, RecursionError) as exc:
        return response(400, {"error": str(exc)})
    guests = BASE["guests"] + (LATE["guests"] if late else [])
    pairs = BASE["never_together"] + (LATE["never_together"] if late else [])
    result = solve(guests, BASE["tables"], pairs, previous)
    result.update(guests=guests, tables=BASE["tables"], never_together=pairs)
    code = {"INFEASIBLE": 422, "UNKNOWN": 503}.get(result["status"], 200)
    print(json.dumps({"status": result["status"], "guest_count": len(guests),
                      "moves": len(result["moved_guests"]),
                      "elapsed_ms": result.get("metrics", {}).get("elapsed_ms")}))
    return response(code, result)
