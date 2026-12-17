"""CP-SAT table assignment with a bounded soft cost and dominant move cost."""
from collections import defaultdict
from time import monotonic

from ortools.sat.python import cp_model
from packing import neighborhood

TIME_LIMIT = 10.0
COLD = {"Heated": 0, "Sheltered": 1, "By the door": 3}


def failure(status, messages):
    return {"status": status, "quality": None, "assignments": {},
            "moved_guests": [], "conflicts": messages}


def validate_plan(guests, tables, pairs, assignments):
    """Check a submitted prior plan or a result independently of the model."""
    ids = {g["id"] for g in guests}
    if not isinstance(assignments, dict) or set(assignments) != ids:
        raise ValueError("Assign every confirmed guest exactly once.")
    available = {t["id"] for t in tables}
    if any(not isinstance(v, str) or v not in available for v in assignments.values()):
        raise ValueError("Unknown table in the plan.")
    for t in tables:
        group = [g for g in guests if assignments[g["id"]] == t["id"]]
        if len(group) > t["capacity"]:
            raise ValueError(f"{t['name']} exceeds capacity.")
        if sum(g.get("wheelchair", False) for g in group) > t["accessible"]:
            raise ValueError(f"{t['name']} needs more wheelchair spaces.")
    for a, b in pairs:
        if assignments[a] == assignments[b]:
            raise ValueError(f"{a} and {b} must sit apart.")


def move_reasons(previous, plan, guests, tables, pairs):
    people = {g["id"]: g for g in guests}
    changes = []
    for guest_id, old in previous.items():
        new = plan[guest_id]
        if old == new:
            continue
        old_table = next(t for t in tables if t["id"] == old)
        remaining = [people[i] for i, t in plan.items() if t == old]
        reasons = []
        for a, b in pairs:
            if guest_id not in (a, b):
                continue
            other = b if a == guest_id else a
            if plan[other] == old:
                reasons.append(f"Must sit apart from {people[other]['name']}.")
                if people[other].get("wheelchair") and sum(t["accessible"] > 0 for t in tables) == 1:
                    reasons.append(f"{old_table['name']} is the only wheelchair-accessible table.")
        if not reasons and len(remaining) == old_table["capacity"]:
            reasons.append(f"{old_table['name']} has no seats left in the updated plan.")
        if not reasons:
            reasons.append("Part of a reassignment to meet all seating rules.")
        changes.append({"id": guest_id, "name": people[guest_id]["name"],
                        "from": old, "to": new, "reasons": reasons})
    return changes


def solve(guests, tables, never_together, previous=None, *, time_limit=TIME_LIMIT):
    started = monotonic()
    previous = previous or {}
    people = {g["id"]: g for g in guests}
    places = {t["id"]: t for t in tables}
    if len(guests) != len(people) or len(tables) != len(places):
        raise ValueError("Guest and table IDs must be unique.")
    if any(i not in people or t not in places for i, t in previous.items()):
        raise ValueError("Unknown guest or table in the previous plan.")
    riders = [i for i, g in people.items() if g.get("wheelchair")]
    capacity = sum(t["capacity"] for t in tables)
    access = sum(min(t["accessible"], t["capacity"]) for t in tables)
    problems = []
    if len(guests) > capacity:
        missing = len(guests) - capacity
        problems.append(f"{len(guests)} guests exceed capacity ({capacity}). Add {missing} more seat{'s' if missing != 1 else ''}.")
    if len(riders) > access:
        missing = len(riders) - access
        problems.append(f"Wheelchair spaces required {len(riders)}, available {access}. Add {missing} wheelchair space{'s' if missing != 1 else ''}.")
    if problems:
        return failure("INFEASIBLE", problems)

    deadline = started + min(time_limit, TIME_LIMIT)
    seed, active, forced = {}, set(), False
    if len(guests) * len(tables) > 2500:
        seed, active, forced = neighborhood(guests, tables, never_together, previous)
    restricted = seed and 0 < len(active) < len(tables)
    if restricted:
        # First solve the smaller model. Never return a local failure as a global one.
        result = _optimize(people, places, never_together, previous, seed, active, forced,
                           started, min(deadline, started + 1.5))
        if result["assignments"]:
            return result
    if monotonic() >= deadline:
        return failure("UNKNOWN", ["Time limit reached before a valid plan was found."])
    return _optimize(people, places, never_together, previous, seed or previous, set(places),
                     False, started, deadline)


def _optimize(people, places, never_together, previous, seed, active, forced, started, deadline):
    guests, tables = list(people.values()), list(places.values())
    riders = [i for i, g in people.items() if g.get("wheelchair")]
    capacity = sum(t["capacity"] for t in tables)
    model = cp_model.CpModel()
    # With just one move, a table already at its wheelchair limit can
    # make room for a forced rider only by moving another rider.
    saturated = {t for t in active if sum(seed.get(i) == t for i in riders) >= places[t]["accessible"]}
    x = {}
    for i in people:
        fixed = i in seed and (seed[i] not in active or
                (previous and len(active) < len(places) and
                 (not forced or (seed[i] in saturated and i not in riders))))
        for t in places:
            if fixed or t not in active:
                x[i, t] = int(seed.get(i) == t)
            else:
                x[i, t] = model.new_bool_var(f"{i}@{t}")
                if i in seed:
                    model.add_hint(x[i, t], int(seed[i] == t))
        if not fixed:
            model.add_exactly_one(x[i, t] for t in places if t in active)

    # Separate assumption literals allow a conflict explanation on infeasibility.
    rules = {}
    def rule(label):
        flag = model.new_bool_var(f"rule{len(rules)}")
        rules[flag.index] = label
        model.add_assumption(flag)
        return flag

    for t, table in places.items():
        if t not in active:
            continue
        seats = rule(f"{table['name']} has {table['capacity']} seats.")
        model.add(sum(x[i, t] for i in people) <= table["capacity"]).only_enforce_if(seats)
        if riders:
            accessible = rule(f"{table['name']} has {table['accessible']} wheelchair spaces.")
            model.add(sum(x[i, t] for i in riders) <= table["accessible"]).only_enforce_if(accessible)
    for a, b in never_together:
        apart = rule(f"{people[a]['name']} and {people[b]['name']} must sit apart.")
        for t in places:
            if type(x[a, t]) is int and type(x[b, t]) is int and x[a, t]+x[b, t] <= 1:
                continue
            model.add(x[a, t] + x[b, t] <= 1).only_enforce_if(apart)

    families = defaultdict(list)
    sides = defaultdict(list)
    for i, g in people.items():
        families[g["family"]].append(i)
        sides[g["side"]].append(i)
    split_costs = []
    split_bound = 0
    for family, members in families.items():
        if len(members) < 2:
            continue
        used = []
        for t in places:
            if t not in active or all(isinstance(x[i, t], int) for i in members):
                used.append(max(x[i, t] for i in members))
                continue
            together = model.new_bool_var(f"{family}@{t}")
            model.add_max_equality(together, [x[i, t] for i in members])
            used.append(together)
        model.add(sum(used) >= 1)
        split_costs.append(sum(used) - 1)
        split_bound += min(len(members), len(tables)) - 1

    elders = [i for i, g in people.items() if g.get("elder")]
    cold_cost = sum(COLD[table["zone"]] * x[i, t] for i in elders for t, table in places.items())
    # Compare the fraction of each side seated near heaters using integer arithmetic.
    bride, groom = sides["bride"], sides["groom"]
    warm = [t for t, table in places.items() if table["zone"] == "Heated"]
    def heated(group):
        return sum(x[i, t] for i in group for t in warm)
    fair_bound = len(bride) * len(groom)
    imbalance = model.new_int_var(0, fair_bound, "warmth_gap")
    model.add_abs_equality(imbalance, len(groom) * heated(bride) - len(bride) * heated(groom))
    scale = fair_bound + 1
    comfort = (5 * sum(split_costs) + cold_cost) * scale + imbalance
    max_soft = (5 * split_bound + max(COLD.values()) * len(elders)) * scale + fair_bound
    move_weight = max_soft + 1
    moves = sum(1 - x[i, t] for i, t in previous.items())
    if len(active) < len(places):
        # Bound the restricted search. Failure falls through to the full model.
        if forced:
            model.add(moves == 1)
        elif previous:
            model.add(moves == 0)
        model.add(comfort >= 0)
    model.minimize(move_weight * moves + comfort)

    solver = cp_model.CpSolver()
    solver.parameters.num_workers = 1
    if seed and not previous:
        # A complete, feasible zero-cost hint is already a global certificate.
        # Preserve the placement of spare seats when many optima tie.
        if (all(len({seed[i] for i in members}) == 1 for members in families.values())
                and all(seed[i] in warm for i in elders)
                and len(groom) * sum(seed[i] in warm for i in bride)
                == len(bride) * sum(seed[i] in warm for i in groom)):
            solver.parameters.fix_variables_to_their_hinted_value = True
    solver.parameters.random_seed = 42
    solver.parameters.max_time_in_seconds = max(0.0, deadline - monotonic())
    status = solver.solve(model)
    if status == cp_model.INFEASIBLE:
        # A feasibility-only run can shrink the sufficient conflict set.
        core = solver.sufficient_assumptions_for_infeasibility()
        if deadline > monotonic() and len(active) == len(places):
            model.clear_objective()
            solver.parameters.max_time_in_seconds = max(0.0, deadline - monotonic())
            if solver.solve(model) == cp_model.INFEASIBLE:
                core = solver.sufficient_assumptions_for_infeasibility()
        return failure("INFEASIBLE", [rules[k] for k in core] or ["No assignment meets every rule."])
    if status == cp_model.UNKNOWN:
        return failure("UNKNOWN", ["Time limit reached before a valid plan was found."])
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        raise RuntimeError(solver.status_name(status))

    plan = {i: t for (i, t), var in x.items() if solver.value(var)}
    validate_plan(guests, tables, never_together, plan)
    moved = move_reasons(previous, plan, guests, tables, never_together)
    # A convertible wheelchair position is available only if the table has a free seat.
    spare_accessible = sum(
        min(table["capacity"] - sum(seat == t for seat in plan.values()),
            table["accessible"] - sum(plan[i] == t for i in riders))
        for t, table in places.items()
    )
    # Nonnegative costs give a universal bound of zero. A forced wheelchair
    # move also gives an exact reduction if CP-SAT proves the one-move optimum.
    proven = ((solver.objective_value == 0 and len(active) < len(places)) or
              (status == cp_model.OPTIMAL and (len(active) == len(places)
                                               or (forced and len(moved) == 1)
                                               or (previous and not moved))))
    return {
        "status": "OPTIMAL" if proven else "FEASIBLE",
        "quality": "proven_optimal" if proven else "best_found",
        "assignments": plan, "moved_guests": moved, "conflicts": [],
        "metrics": {
            "elapsed_ms": round((monotonic() - started) * 1000, 1),
            "moves": len(moved), "spare_seats": capacity - len(people),
            "spare_accessible": spare_accessible,
            "warm_elders": sum(plan[i] in warm for i in elders), "elders": len(elders),
            "split_penalty": sum(solver.value(c) for c in split_costs),
            "cold_penalty": solver.value(cold_cost), "warmth_gap": solver.value(imbalance),
            "move_weight": move_weight, "soft_cost": solver.value(comfort),
            "score": round(solver.objective_value),
        },
    }
