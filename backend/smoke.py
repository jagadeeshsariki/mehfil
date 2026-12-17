"""Small standalone proof that the native CP-SAT library runs in Lambda."""
import json
import platform

import ortools
from ortools.sat.python import cp_model


def handler(event, context):
    model = cp_model.CpModel()
    x = model.new_int_var(0, 10, "x")
    model.add(2 * x <= 7)
    model.maximize(x)
    solver = cp_model.CpSolver()
    solver.parameters.num_workers = 1
    solver.parameters.max_time_in_seconds = 10
    status = solver.solve(model)
    result = {
        "architecture": platform.machine(),
        "ortools": ortools.__version__,
        "status": solver.status_name(status),
        "x": solver.value(x) if status in (cp_model.OPTIMAL, cp_model.FEASIBLE) else None,
    }
    return {
        "statusCode": 200 if status == cp_model.OPTIMAL and result["x"] == 3 else 503,
        "headers": {"Content-Type": "application/json", "Cache-Control": "no-store"},
        "body": json.dumps(result),
    }
