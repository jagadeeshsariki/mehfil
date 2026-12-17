"""Enforce a wall-clock cutoff even if a native solver call exceeds its search limit."""
import json
import subprocess
import sys
from pathlib import Path


def run_solver(guests, tables, pairs, previous, timeout=10):
    payload = json.dumps([guests, tables, pairs, previous]).encode()
    try:
        process = subprocess.run([sys.executable, str(Path(__file__).resolve())],
                                 input=payload, capture_output=True, timeout=timeout, check=True)
    except subprocess.TimeoutExpired:
        return {"status": "UNKNOWN", "quality": None, "assignments": {}, "moved_guests": [],
                "conflicts": ["The solver reached its time limit. No new plan was saved."]}
    return json.loads(process.stdout)


if __name__ == "__main__":
    from solver import solve
    print(json.dumps(solve(*json.load(sys.stdin), time_limit=8.5)))
