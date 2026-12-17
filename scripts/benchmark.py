"""Time three sequential requests per scenario. No concurrency or traffic generation."""
import json
import statistics
import sys
import time
from urllib.request import Request
from http_client import open_url

base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000").rstrip("/")


def post(path, data, key=None):
    headers = {"Content-Type":"application/json"}
    if key:
        headers["Authorization"] = "Bearer " + key
    req = Request(base+path, data=json.dumps(data).encode(), headers=headers)
    start = time.monotonic()
    with open_url(req,timeout=35) as response:
        result = json.load(response)
    return result, time.monotonic()-start


def measure():
    results = []
    for n in range(1,4):
        first, load_seconds = post("/events", {"sample":"wedding"})
        second, late_seconds = post("/events/"+first["event_id"]+"/rsvp", {}, first["token"])
        initial, final = second["plans"]
        original = initial["assignments"]
        moves = sum(final["assignments"][i] != t for i,t in original.items())
        if (len(original) != 396 or len(final["assignments"]) != 400 or moves != 1
                or final["quality"] != "proven_optimal"):
            raise SystemExit("Unexpected plan. Run scripts/verify.py to diagnose.")
        sample = [load_seconds, late_seconds, initial["metrics"]["elapsed_ms"], final["metrics"]["elapsed_ms"]]
        results.append(sample)
        print(f"Run {n}   {load_seconds:.2f}s / {late_seconds:.2f}s HTTP   {sample[2]} / {sample[3]} ms solver",flush=True)
        if n != 3:
            time.sleep(1.1)
    print("Medians for initial seating and late RSVP")
    values = [statistics.median(col) for col in zip(*results)]
    print("HTTP {:.2f}s / {:.2f}s   Solver {:.1f} ms / {:.1f} ms".format(*values))
    worst = max(row[1] for row in results)
    print(f"Slowest RSVP including HTTP {worst:.2f}s. Target under 5s " + ("met" if worst < 5 else "missed"))


if __name__ == "__main__":
    measure()
