import json
from pathlib import Path
import random
import sys
import time
import unittest
from unittest.mock import patch, Mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
import app
import events
import store
from guest_csv import read_csv
from solver import solve, validate_plan
from worker import run_solver

CSV = (ROOT / "frontend/public/wedding-400.csv").read_text() if (ROOT / "frontend").exists() else None
HEADER = "id,name,family,side,elder,wheelchair,rsvp,never_together\n"
ROW = "a,Asha,Rao,bride,1,0,confirmed,\n"
W = events.WEDDING
BASE = [g for g in W["guests"] if not g.get("late")]
IDS = {g["id"] for g in BASE}
PAIRS = [p for p in W["never_together"] if set(p) <= IDS]


class CsvBoundary(unittest.TestCase):
    @unittest.skipUnless(CSV, "Mount frontend/public to check the downloadable file")
    def test_download_matches_sample(self):
        guests, pairs = read_csv(CSV)
        self.assertEqual(guests, W["guests"])
        self.assertCountEqual(pairs, W["never_together"])

    def test_quotes_unicode_forward_links_and_reverse_duplicate(self):
        guests, pairs = read_csv("\ufeff"+HEADER+'a,"Rao, आशा",Rao,bride,yes,false,confirmed,b\n'
                                 +'b,Amit,Rao,groom,0,1,late,a\n')
        self.assertEqual(guests[0]["name"], "Rao, आशा")
        self.assertTrue(guests[1]["late"])
        self.assertEqual(pairs, [["a","b"]])

    def test_bad_rows(self):
        for bad in ["", ROW, HEADER, HEADER+ROW*2, HEADER+ROW.rstrip()+"a",
                    HEADER+ROW.rstrip()+"z", HEADER+ROW.replace("bride","typo"),
                    HEADER+ROW.replace(",1,",",2,"), HEADER+ROW.replace("confirmed","late"),
                    HEADER+ROW.replace("Asha",""), HEADER+ROW.replace("a,Asha","__proto__,Asha"),
                    HEADER+ROW.strip()+",", HEADER+ROW.replace("Asha",'"Asha'), "a"*131073]:
            with self.subTest(data=bad[:100]), self.assertRaises(ValueError):
                read_csv(bad)

    def test_size_limit(self):
        with self.assertRaisesRegex(ValueError, "400"):
            read_csv(HEADER+"".join(str(n)+ROW for n in range(401)))


class FullWedding(unittest.TestCase):
    def test_stability_and_both_certificates(self):
        self.assertEqual((len(BASE), len(W["guests"]), len(W["tables"])), (396,400,40))
        self.assertEqual(len({g["name"] for g in W["guests"]}), 400)
        base = solve(BASE, W["tables"], PAIRS)
        validate_plan(BASE, W["tables"], PAIRS, base["assignments"])
        self.assertEqual(base["metrics"]["score"], 0)
        self.assertEqual(base["metrics"]["spare_seats"],4)
        self.assertGreaterEqual(base["metrics"]["spare_accessible"],2)
        # Independently rule out zero moves, including at any other accessible table.
        open_tables = []
        for t in W["tables"]:
            group = [g for g in BASE if base["assignments"][g["id"]] == t["id"]]
            if len(group) < t["capacity"] and sum(g["wheelchair"] for g in group) < t["accessible"]:
                open_tables.append(t["id"])
        self.assertEqual(open_tables, [base["assignments"]["g007"]])
        self.assertIn(["g007","g397"], W["never_together"])
        late = solve(W["guests"], W["tables"], W["never_together"], base["assignments"])
        validate_plan(W["guests"], W["tables"], W["never_together"], late["assignments"])
        self.assertEqual(late["status"],"OPTIMAL")
        self.assertEqual([g["id"] for g in late["moved_guests"]],["g007"])
        self.assertEqual(late["metrics"]["split_penalty"],0)
        self.assertEqual(late["metrics"]["cold_penalty"],0)
        self.assertLess(late["metrics"]["elapsed_ms"],5000)

    def test_no_move_if_separation_is_removed(self):
        base = solve(BASE, W["tables"], PAIRS)
        late = solve(W["guests"], W["tables"], PAIRS, base["assignments"])
        self.assertEqual(late["status"], "OPTIMAL")
        self.assertEqual(late["moved_guests"], [])

    def test_shuffled_file_with_internal_family_conflict(self):
        guests = BASE.copy()
        random.Random(56).shuffle(guests)
        pairs = PAIRS + [["g001","g002"]]
        result = run_solver(guests, W["tables"], pairs, None)
        validate_plan(guests, W["tables"], pairs, result["assignments"])
        self.assertEqual(result["quality"], "best_found")

    def test_wall_timeout(self):
        result = run_solver(BASE, W["tables"], PAIRS, None, timeout=.001)
        self.assertEqual(result["status"], "UNKNOWN")
        self.assertFalse(result["assignments"])


def call(route, body=None, session=None):
    req = {"routeKey": route, "body": json.dumps(body or {})}
    if session:
        req.update(pathParameters={"id":session["event_id"]},
                   headers={"Authorization":"Bearer "+session["token"]})
    response = app.handler(req, None)
    return response["statusCode"], json.loads(response["body"])


class Events(unittest.TestCase):
    def setUp(self):
        self.records = {}
        def write(key, version):
            records = self.records.setdefault(key, [])
            if len(records) == version["plan"]["version"]:
                return False
            records.append(version)
            return True
        for m in (patch.object(store,"append",side_effect=write),
                  patch.object(store,"history",side_effect=lambda key:list(self.records.get(key, []))),
                  patch.object(events,"run_solver",side_effect=solve)):
            m.start()
            self.addCleanup(m.stop)

    def test_secret_required_and_replay_safe(self):
        code, first = call("POST /events", {"sample":"mini"})
        self.assertEqual(code, 200)
        wrong = dict(first, token="1"*64)
        for route in ("GET /events/{id}/plans","POST /events/{id}/rsvp"):
            self.assertEqual(call(route, session=wrong)[0],403)
            self.assertEqual(call(route)[0],403)
        code, second = call("POST /events/{id}/rsvp", session=first)
        self.assertEqual(code, 200)
        self.assertEqual(len(second["plans"]),2)
        self.assertEqual(first["plans"][0],second["plans"][0])
        self.assertNotIn(first["token"], json.dumps(second))
        self.assertNotIn(first["token"], json.dumps(self.records))
        self.assertEqual(call("POST /events/{id}/rsvp", session=first)[1],second)
        self.assertEqual(call("GET /events/{id}/plans", session=first)[1],second)

    def test_reject_before_write(self):
        for invalid in [{"csv":HEADER+ROW+ROW},{"sample":"other"},{"csv":HEADER+ROW,"tables":[]},
                        {"csv":1},{"sample":"mini","guests":[]},{"csv":"x"*270000}]:
            self.assertEqual(call("POST /events",invalid)[0],400)
        self.assertFalse(self.records)

    def test_failed_rsvp_preserves_original(self):
        text = HEADER + ROW + "".join(f"b{i},Name,F,groom,0,1,late,\n" for i in range(13))
        code, data = call("POST /events", {"csv":text})
        self.assertEqual(code,200)
        code, result = call("POST /events/{id}/rsvp", session=data)
        self.assertEqual(code,422)
        self.assertIn("wheelchair",result["conflicts"][0])
        self.assertEqual(call("GET /events/{id}/plans",session=data)[1]["plans"],data["plans"])

    def test_no_pending_guests(self):
        code, data = call("POST /events", {"csv":HEADER+ROW})
        self.assertEqual(code,200)
        self.assertEqual(call("POST /events/{id}/rsvp",session=data)[0],409)


class Expiry(unittest.TestCase):
    def test_expired_items_hidden_before_physical_deletion(self):
        db = Mock()
        db.query.return_value = {"Items":[{"expires_at":{"N":str(int(time.time())-1)}}]}
        with patch.object(store,"database",return_value=(db,"test")):
            self.assertEqual(store.history("expired"),[])
