import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
import app
import smoke
from solver import solve, validate_plan


def person(i, **kwargs):
    return {"id": i, "name": i, "family": i, "side": "bride", **kwargs}


def table(i, capacity, access=0, zone="Heated"):
    return {"id": i, "name": i, "capacity": capacity, "accessible": access, "zone": zone}


def call(payload):
    result = app.handler({"routeKey": "POST /solve", "body": json.dumps(payload)}, None)
    return result["statusCode"], json.loads(result["body"])


class HardConstraints(unittest.TestCase):
    def test_exactly_one_table_and_never_over_capacity(self):
        guests = [person(i) for i in "ABC"]
        result = solve(guests, [table("X", 1), table("Y", 2)], [])
        self.assertEqual(result["status"], "OPTIMAL")
        self.assertEqual(set(result["assignments"]), set("ABC"))
        self.assertCountEqual(result["assignments"].values(), ["X", "Y", "Y"])

    def test_capacity_failure(self):
        plan = solve([person(i) for i in "AB"], [table("X", 1)], [])
        self.assertEqual(plan["status"], "INFEASIBLE")
        self.assertIn("2 guests exceed capacity (1)", plan["conflicts"][0])
        self.assertFalse(plan["assignments"])

    def test_apart_overrides_family_and_stability(self):
        guests = [person(i, family="Same") for i in "AB"]
        plan = solve(guests, [table("X", 2), table("Y", 2)], [["A", "B"]], {"A":"X", "B":"X"})
        self.assertNotEqual(*plan["assignments"].values())
        self.assertEqual(len(plan["moved_guests"]), 1)

    def test_wheelchair_requires_place_even_if_colder(self):
        guests = [person("A", wheelchair=True, elder=True), person("B", wheelchair=True)]
        tables = [table("X", 2, 1), table("Y", 2, 1, "Sheltered"), table("Z", 2)]
        plan = solve(guests, tables, [])
        self.assertCountEqual(plan["assignments"].values(), ["X","Y"])

    def test_full_table_has_no_spare_accessible_seat(self):
        plan = solve([person("A", wheelchair=True)], [table("X", 1, 1), table("Y", 1)], [])
        self.assertEqual(plan["metrics"]["spare_seats"], 1)
        self.assertEqual(plan["metrics"]["spare_accessible"], 0)
        full = solve([person("A"), person("B")], [table("X", 2, 2)], [])
        self.assertEqual(full["metrics"]["spare_accessible"], 0)

    def test_wheelchair_shortage(self):
        plan = solve([person("A", wheelchair=True)], [table("X", 6)], [])
        self.assertEqual(plan["status"], "INFEASIBLE")
        self.assertIn("wheelchair", plan["conflicts"][0])

    def test_apart_conflicts_with_only_accessible_table(self):
        guests = [person(i, wheelchair=True) for i in "AB"]
        plan = solve(guests, [table("X", 2, 2), table("Y", 2)], [["A", "B"]])
        self.assertEqual(plan["status"], "INFEASIBLE")
        self.assertIn("A and B must sit apart.", plan["conflicts"])
        self.assertIn("Y has 0 wheelchair spaces.", plan["conflicts"])


class Ranking(unittest.TestCase):
    def test_zero_moves_beats_better_warmth_and_family_grouping(self):
        guests = [person(i, family="Same", elder=True) for i in "AB"]
        old = {"A":"X", "B":"Y"}
        plan = solve(guests, [table("X", 2, zone="By the door"), table("Y", 2)], [], old)
        self.assertEqual(plan["assignments"], old)
        self.assertEqual(plan["moved_guests"], [])
        self.assertGreater(plan["metrics"]["move_weight"], plan["metrics"]["soft_cost"])

    def test_fair_heat_share_when_other_preferences_tie(self):
        guests = [person(i, side="bride" if i in "AB" else "groom") for i in "ABCD"]
        plan = solve(guests, [table("X", 2), table("Y", 2, zone="Sheltered")], [])
        self.assertEqual(plan["metrics"]["warmth_gap"], 0)

    def test_elder_prefers_warmth(self):
        plan = solve([person("A", elder=True)], [table("X", 1, zone="By the door"), table("Y", 1)], [])
        self.assertEqual(plan["assignments"]["A"], "Y")

    def test_time_limit_not_reported_as_infeasible(self):
        plan = solve([person("A")], [table("X", 1)], [], time_limit=0)
        self.assertEqual(plan["status"], "UNKNOWN")
        self.assertIsNone(plan["quality"])

    def test_best_found_label(self):
        from ortools.sat.python import cp_model
        actual = cp_model.CpSolver.solve
        def feasible(solver, model):
            self.assertEqual(actual(solver, model), cp_model.OPTIMAL)
            return cp_model.FEASIBLE
        with patch.object(cp_model.CpSolver, "solve", feasible):
            result = solve([person("A")], [table("X", 1)], [])
            self.assertEqual(result["quality"], "best_found")


class Api(unittest.TestCase):
    def test_smoke(self):
        result = smoke.handler({}, None)
        self.assertEqual(result["statusCode"], 200)
        self.assertEqual(json.loads(result["body"])["x"], 3)

    def test_reject_invalid_or_missing_previous(self):
        for data in ({"late":True}, {"late":True, "previous":{}}, {"late":1},
                     {"previous":[]}, {"guests":[]}, None, {"late":True,"previous":dict.fromkeys(
                        [g["id"] for g in app.BASE["guests"]], "T1")}):
            with self.subTest(data=data):
                self.assertEqual(call(data)[0], 400)

    def test_twenty_plus_four_one_move_is_proven(self):
        code, base = call({})
        self.assertEqual(code, 200)
        self.assertEqual(len(base["assignments"]), 20)
        self.assertEqual(base["metrics"]["spare_seats"], 4)
        self.assertGreaterEqual(base["metrics"]["spare_accessible"], 2)
        self.assertEqual(base["metrics"]["split_penalty"], 0)
        code, late = call({"late":True, "previous":base["assignments"]})
        self.assertEqual(code, 200)
        self.assertEqual(late["quality"], "proven_optimal")
        self.assertEqual(len(late["assignments"]), 24)
        self.assertEqual(late["metrics"]["spare_accessible"], 0)
        validate_plan(late["guests"], late["tables"], late["never_together"], late["assignments"])
        # Only T1 has wheelchair places. g21 must sit there and g03 must sit apart.
        self.assertEqual(base["assignments"]["g03"], "T1")
        changed = [i for i, t in base["assignments"].items() if late["assignments"][i] != t]
        self.assertEqual(changed, ["g03"])
        self.assertEqual([m["id"] for m in late["moved_guests"]], changed)
        self.assertIn("Nirmala Mehta", late["moved_guests"][0]["reasons"][0])
        self.assertEqual({late["assignments"][g["id"]] for g in app.LATE["guests"]}, {"T1"})
        self.assertEqual(late["metrics"]["score"], late["metrics"]["move_weight"] + late["metrics"]["soft_cost"])
