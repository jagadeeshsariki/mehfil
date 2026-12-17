"""Run against SAM locally or a real API Gateway URL. No dependencies."""
import json
import sys
from urllib.request import Request
from urllib.error import HTTPError
from pathlib import Path
from http_client import open_url
import time


def check(condition, message):
    if not condition:
        raise SystemExit(message)


def request(path, body=None, token=None, expected=200):
    payload = None if body is None else json.dumps(body).encode()
    headers = {"Content-Type":"application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = Request(base + path, data=payload, headers=headers)
    for attempt in range(3):
        try:
            with open_url(req, timeout=35) as response:
                check(expected == response.status, f"Expected HTTP {expected}, received {response.status}")
                return json.load(response)
        except HTTPError as error:
            if error.code == expected:
                return json.load(error)
            if error.code == 429 and attempt < 2:
                time.sleep(1.3)
                continue
            raise SystemExit(f"HTTP {error.code} on {path.split('/')[1]}: {error.read()[:180]!r}") from None


def verify(plan, expected):
    check(plan["status"] == "OPTIMAL" and plan["quality"] == "proven_optimal", "Optimality check failed")
    ids = {g["id"] for g in plan["guests"]}
    assignments = plan["assignments"]
    check(len(plan["guests"]) == len(ids) == expected and set(assignments) == ids, "Missing or duplicate guest")
    check(set(assignments.values()) <= {t["id"] for t in plan["tables"]}, "Unknown table")
    for t in plan["tables"]:
        seated = [g for g in plan["guests"] if assignments[g["id"]] == t["id"]]
        check(len(seated) <= t["capacity"], "Capacity exceeded")
        check(sum(g.get("wheelchair", False) for g in seated) <= t["accessible"], "Access exceeded")
    for a, b in plan["never_together"]:
        check(assignments[a] != assignments[b], "Separation violated")
    print(f'{expected} seated · {plan["status"]} · {plan["metrics"]["elapsed_ms"]} ms in solver')


base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000").rstrip("/")
smoke = request("/smoke")
print(smoke)
check(smoke["status"] == "OPTIMAL" and smoke["x"] == 3 and smoke["architecture"] == "aarch64", "Smoke failed")
time.sleep(1.1)
first = request("/solve", {})
verify(first, 20)
check(first["metrics"]["spare_accessible"] >= 2 and first["metrics"]["spare_seats"] >= 4, "No buffer")
time.sleep(1.1)
second = request("/solve", {"late": True, "previous": first["assignments"]})
verify(second, 24)
check(second["metrics"]["spare_accessible"] == 0, "Full tables should have no open spots")
moved = [i for i, t in first["assignments"].items() if second["assignments"][i] != t]
check(moved == ["g03"] == [m["id"] for m in second["moved_guests"]], "Unexpected movement")
check(bool(second["moved_guests"][0]["reasons"]), "Missing reasons")
print(json.dumps(second["moved_guests"], indent=2))

csv = (Path(__file__).resolve().parents[1] / "frontend/public/wedding-400.csv").read_text()
for payload in [{"sample":"wedding"}, {"csv":csv}]:
    start = time.monotonic()
    created = request("/events", payload)
    first, = created["plans"]
    verify(first, 396)
    check(first["version"] == 1 and first["late_count"] == 4, "Expected four pending guests")
    check(first["metrics"]["spare_accessible"] >= 2 and first["metrics"]["spare_seats"] == 4, "No buffer")
    path = "/events/" + created["event_id"]
    key = created["token"]
    mid = time.monotonic()
    updated = request(path+"/rsvp", {}, key)
    end = time.monotonic()
    prior, second = updated["plans"]
    verify(second, 400)
    check(second["version"] == 2 and second["late_count"] == 0 and first == prior, "Lost version")
    moved = [i for i,t in prior["assignments"].items() if second["assignments"][i] != t]
    check(moved == ["g007"] == [m["id"] for m in second["moved_guests"]], "Unexpected changes")
    check(len({second["assignments"][g["id"]] for g in second["guests"] if g.get("late")}) == 1,
          "Late family separated")
    print(f'{created["source"]} · create {mid-start:.2f}s · RSVP {end-mid:.2f}s including HTTP · 395 unchanged')
    check("token" not in updated, "Key leaked")
    check(request(path+"/plans", token=key) == updated, "Stored plans differ")
    if "csv" in payload:
        check(request(path+"/rsvp", {}, key) == updated, "Replay changed the plan")
        request(path+"/plans", token="0"*64, expected=403)
        request("/events", {"csv":"bad,header"}, expected=400)
print("PASS · event history, CSV parity, replay protection, rejection of wrong keys and invalid headers")
