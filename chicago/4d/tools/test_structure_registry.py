#!/usr/bin/env python3
"""Cross-year structure queries against the records, fire clock and sidecars."""

from __future__ import annotations

import contextlib
import datetime as dt
import io
import json
import unittest
from unittest.mock import patch

import structure_registry as R


class StructureRegistryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.registry = R.build_registry()
        cls.data = R.ROOT / "data"
        cls.rows = cls.registry["phases"]

    def query(self, sid, day, **kwargs):
        small = {**self.registry, "phases": [r for r in self.rows if r["id"] == sid]}
        return R.select(small, day, **kwargs)

    def test_all_canonical_and_alternate_phases(self):
        # An inventory cannot start at the list of bakes or at the list of scenes.
        paths = list((self.data / "structures").glob("*.json"))
        paths.extend((self.data / "structures/versions").glob("*/*.json"))
        by_key = {(r["record"], r["phase"]): r for r in self.rows}
        self.assertEqual(len(by_key), len(self.rows))
        for path in paths:
            record = R.read(path)
            for p in record["phases"]:
                row = by_key.pop((path.relative_to(R.ROOT).as_posix(), p["id"]))
                self.assertEqual(row["id"], record["id"])
                self.assertEqual(row["documented_range"], p["documented_range"])
                if row["version"] is None:
                    self.assertEqual(row["built"], record.get("built"))
        self.assertFalse(by_key)
        self.assertEqual(self.registry, json.loads(json.dumps(self.registry, allow_nan=False)))

    def test_existing_scene_assets_and_scope(self):
        for sid, day in self.registry["scenes"].items():
            decisions = R.select(self.registry, day, scene=sid)
            self.assertEqual(len(decisions), len(self.rows))
            chosen = [r for r in decisions if sid in r["selected_scenes"]]
            self.assertEqual(len(chosen), len({r["id"] for r in chosen}), sid)
            self.assertTrue(all(r["reason"] or r["asset"] and r["eligible"] for r in decisions))
            index = self.data / "sidecars" / sid / "index.json"
            if index.exists():
                self.assertEqual({r["id"]: r["asset"] for r in chosen},
                                 {r["id"]: r["asset"] for r in R.read(index)["structures"]}, sid)
        # A candidate date alone does not opt the record into a new scene.
        independent = self.query("glessner_house", "1893-07-01")
        self.assertTrue(any(r["eligible"] for r in independent))
        empty = {**self.registry, "scenes": {**self.registry["scenes"], "empty": "1893-07-01"}}
        self.assertFalse(any(r["eligible"] for r in R.select(empty, "1893-07-01", scene="empty")))
        with self.assertRaises(ValueError):
            R.select(self.registry, "1893-07-01", scene="1933")

    def test_inventory_year_is_not_the_scene_day(self):
        courthouse, = self.query("cook_county_courthouse_1835", "1835-07-01")
        self.assertIn(1835, courthouse["inventory_years"])
        self.assertNotIn("1835", courthouse["selected_scenes"])
        self.assertEqual(courthouse["reason"], "before_phase")
        self.assertIsNone(courthouse["built"])
        fall, = self.query(courthouse["id"], "1835-10-01")
        self.assertEqual(fall["reason"], "unregistered_asset")
        self.assertIsNone(fall["asset"])
        pen, = self.query("estray_pen", "1835-07-01")
        self.assertEqual(pen["reason"], "another_layer")
        self.assertIsNone(pen["asset"])

    def test_same_asset_and_explicit_alternates(self):
        name = "glessner_house"
        original, = (r for r in self.query(name, "1904-07-01") if r["eligible"])
        query, = (r for r in self.query(name, "1893-07-01") if r["eligible"])
        self.assertEqual(query["asset"], original["asset"])
        alternate, = (r for r in self.query(name, "1893-07-01", versions={name: "pre-v4"}) if r["eligible"])
        self.assertEqual(alternate["asset"], "gltf/versions/glessner_house/pre-v4/glessner_house__as_built_1887.glb")
        self.assertNotEqual(query["asset"], alternate["asset"])
        with self.assertRaises(ValueError):
            self.query(name, "1893-07-01", versions={name: "nonexistent"})
        for sid, label in (("bates_auction_room", "fixture"), ("robbins_house_2126_prairie", "completed")):
            day = "1835-07-01" if label == "fixture" else "1904-07-01"
            self.assertFalse(any(r["eligible"] for r in self.query(sid, day, versions={sid: label})))

    def test_en_bounds_and_bad_inputs(self):
        sid = "keith_house_1808_prairie"
        day = dt.date(1893, 7, 1)
        row, = self.query(sid, day)
        e, n = row["local_e"], row["local_n"]
        edge, = self.query(sid, day, bounds=(e, n, e, n))
        self.assertTrue(edge["eligible"])
        other, = self.query(sid, day, bounds=(e+.1, n, e+.5, n))
        self.assertEqual(other["reason"], "outside_bounds")
        for bad in [(3, 2), (1, 0, 0, 1), (0, 0, float("nan"), 1), (0, 0, True, 2)]:
            with self.assertRaises(ValueError):
                self.query(sid, day, bounds=bad)
        for bad in ["1893", "1893-02-29", "1893-07-01T04:00", 1893, None]:
            with self.assertRaises(ValueError):
                self.query(sid, bad)

    def test_exterior_change_and_overlapping_phases(self):
        sid = "glessner_house"
        for day, reason in [("1887-11-30", "before_phase"), ("1887-12-01", None),
                            ("1946-08-31", None), ("1946-09-01", "phase_ended")]:
            original, = (r for r in self.query(sid, day) if not r["version"])
            self.assertEqual(original["reason"], reason)
            self.assertTrue(original["present_status"])
        conflict = self.query("sauganash_hotel", "1831-06-01")
        self.assertEqual(len(conflict), 2)
        self.assertTrue(all(r["reason"] == "overlapping_phases" for r in conflict))
        winner, = (r for r in self.query("sauganash_hotel", "1835-07-01") if r["eligible"])
        self.assertEqual(winner["phase"], "frame_1831")

    def test_unknowns_and_ambiguous_build_years(self):
        monument, = self.query("fort_dearborn_massacre_monument_1893", "1893-07-01")
        self.assertEqual(monument["reason"], "unknown_start_day")
        row, = self.query("keith_house_1808_prairie", "1893-07-01")
        for edits, reason in [
            ({"documented_range": {}}, "unknown_range"),
            ({"documented_range": {**row["documented_range"], "from": "unknown"}}, "unknown_range"),
            ({"local_e": None}, "unknown_position"),
            ({"asset_registered": False}, "unregistered_asset"),
            ({"built": {"value": "unknown"}}, "unknown_build_date"),
            ({"built": {"value": 1904}}, "before_construction"),
            ({"built": {"value": "1888 or 1904"}}, "ambiguous_construction"),
        ]:
            synthetic = {**self.registry, "phases": [{**row, **edits}]}
            decision, = R.select(synthetic, "1893-07-01")
            self.assertEqual(decision["reason"], reason)
            self.assertFalse(decision["eligible"])

    def test_fire_and_demolition_do_not_extend_or_recycle_a_phase(self):
        pre, = self.query("oleary_barn_1871", "1871-10-08")
        self.assertTrue(pre["eligible"])
        national, = self.query("national_elevator_1871", "1871-10-08")
        self.assertTrue(national["eligible"])
        mill, = self.query("lull_holmes_planing_mill_1871", "1871-10-08")
        self.assertEqual(mill["reason"], "fire_risk")
        for sid in ("oleary_barn_1871", "chicago_pumping_station_1871", "st_michaels_church_1871"):
            after, = self.query(sid, "1871-10-09")
            self.assertEqual(after["reason"], "fire_damage")
        tower, = self.query("chicago_water_tower_1871", "1893-07-01")
        self.assertEqual(tower["fire_1871"]["fate"], "survives")
        self.assertEqual(tower["reason"], "after_phase")
        lost, = self.query("goodman_house_1612_prairie", "1960-01-01")
        self.assertEqual(lost["reason"], "demolition_year_or_later")
        self.assertTrue(lost["demolition"]["source"])

    def test_survival_and_context_are_separate_from_asset_eligibility(self):
        from cross_year_sites import sites

        def query(day, scene=None):
            dates = {scene: day} if scene else self.registry["scenes"]
            rows = R.select(self.registry, day, scene=scene)
            return {r["id"]: r for r in sites(rows, dt.date.fromisoformat(day), dates)}

        july = query("1893-07-01")
        self.assertEqual(len(july), len({r["id"] for r in self.rows}))
        placements = [p for r in july.values() for p in r["placements"]]
        self.assertEqual(len(placements), 168)
        loans = [p for p in placements if p["kind"] == "borrowed_exterior"]
        self.assertEqual(len(loans), 161)
        self.assertEqual(len({p["fallback"] for p in loans if p["fallback"]}), 53)
        for p in loans:
            self.assertTrue(any(r["asset"] == p["asset"] and r["phase"] == p["model_reuse"]["phase"]
                                for r in july[p["id"]]["phases"]))
        # A rear building must keep its own identity and must never claim
        # the street-facing house as a fallback at the shared address.
        for sid in ("spalding_house_1637_prairie_coach_house", "hibbard_house_1701_prairie_coach_house",
                    "kellogg_house_1709_prairie_coach_house", "dexter_house_1721_prairie_coach_house",
                    "dexter_house_1721_prairie_frame_house", "pullman_house_1729_prairie_conservatory",
                    "pullman_house_1729_prairie_ranges", "pullman_glasshouse_1800_calumet_pavilion",
                    "pullman_glasshouse_1800_calumet_north", "pullman_glasshouse_1800_calumet_east",
                    "pullman_glasshouse_1800_calumet_east_end", "pullman_lodge_1800_calumet",
                    "doane_house_1827_prairie_coach_house", "house_1836_calumet_coach_house",
                    "shed_1834_1900_prairie", "house_1931_indiana_rear_dwelling",
                    "first_presbyterian_church_2029_indiana_dwelling", "tucker_smith_house_2140_prairie_coach_house"):
            placed, = july[sid]["placements"]
            self.assertEqual((placed["id"], placed["kind"]), (sid, "borrowed_exterior"))
            self.assertEqual(placed["model_reuse"]["scene"], "1904")
            self.assertIsNone(placed["fallback"], sid)
        self.assertEqual(july["house_1608_prairie"]["placements"][0]["fallback"], "prairie_1893_address_1608")
        self.assertIsNone(july["house_1601_indiana"]["placements"][0]["fallback"])
        self.assertEqual(july["sears_meeker_house_1815_prairie"]["placements"][0]["kind"], "reconstruction")
        for earlier, later in (("plymouth_congregational_church_1871", "south_1893_st_marys"),
                               ("central_elevator_b_1871", "central_elevator_b_1893")):
            row = july[earlier]
            self.assertEqual(row["placements"][0]["id"], later)
            self.assertEqual(row["phases"][0]["status"], "same building, check appearance")
            self.assertFalse(row["phases"][0]["eligible"])
        self.assertEqual(july["haven_school_1871"]["phases"][0]["status"], "lost")
        self.assertFalse(july["haven_school_1871"]["placements"])
        for old, new, year in (("haven_school_1871", "south_1893_haven_school", 1885),
                               ("central_elevator_a_1871", "central_elevator_a_1893", 1872)):
            self.assertEqual(july[old]["review"]["status"], "gone")
            self.assertFalse(july[old]["placements"])
            successor = july[old]["successor"]
            self.assertEqual((successor["id"], successor["built"]), (new, year))
            self.assertEqual(successor["scene"], "1893_downtown")
            self.assertNotIn("asset", successor)
            self.assertIn("greeley_carlson_1891_92_volume_1", successor["sources"])
        self.assertNotIn("successor", july["central_elevator_b_1871"])
        self.assertNotIn("successor", july["st_lukes_hospital_1871"])
        self.assertNotIn("successor", query("1893-07-01", "1893")["haven_school_1871"])
        held = [row for row in july.values() if row["review"] and row["review"]["status"] == "review"]
        self.assertGreaterEqual(len(held), 10)
        self.assertTrue(all(not row["placements"] for row in held))
        self.assertTrue(all(not p["placements"] for p in query("1893-07-01", "1893").values()))
        other_day = query("1893-07-02")
        self.assertNotIn("successor", other_day["haven_school_1871"])
        self.assertIsNone(other_day["ic_round_house_1871"]["review"])
        self.assertFalse(other_day["central_elevator_b_1871"]["placements"])
        later = query("1933-07-01")
        self.assertEqual(later["pullman_house_1729_prairie"]["review"]["status"], "gone")
        self.assertFalse(later["pullman_house_1729_prairie"]["placements"])
        self.assertEqual(later["goodman_house_1612_prairie"]["placements"][0]["kind"], "reviewed_exterior")

    def test_replacement_requires_a_distinct_dated_context_record(self):
        from cross_year_sites import _successors
        target = dt.date(1893, 7, 1)
        scenes = {"1893_downtown": target.isoformat()}
        link = dict(scene="1893_downtown", layer="south_fronts", id="south_1893_haven_school", built=1885)
        review = dict(status="gone", sources=["chicago_board_education_1885"], successor=link)
        for invalid in (dict(review, status="direct"), dict(review, sources=["unrelated"]),
                        dict(review, successor=dict(link, built=1894)),
                        dict(review, successor=dict(link, id="missing"))):
            with self.assertRaises(ValueError):
                _successors({"haven_school_1871": invalid}, scenes, target)

    def test_site_query_shows_new_registration_without_moving_the_source_phase(self):
        out = io.StringIO()
        with patch.object(R, "build_registry", return_value=self.registry), contextlib.redirect_stdout(out):
            R.main(["--scene", "1893_downtown", "--sites", "--id", "central_elevator_b_1871"])
        row, = json.loads(out.getvalue())["sites"]
        self.assertEqual(row["phases"][0]["selected_scenes"], ["1871"])
        self.assertAlmostEqual(row["phases"][0]["local_e"], 1580.17, places=2)
        self.assertAlmostEqual(row["placements"][0]["local_e"], 1461.96, places=2)

    def test_cli_names_reasons_without_mutating_records(self):
        out = io.StringIO()
        with patch.object(R, "build_registry", return_value=dict(self.registry)), contextlib.redirect_stdout(out):
            R.main(["--id", "sauganash_hotel", "--date", "1831-07-01"])
        rows = json.loads(out.getvalue())["phases"]
        self.assertEqual([r["reason"] for r in rows], ["overlapping_phases"] * 2)
        self.assertTrue(all("eligible" not in row for row in self.rows))


if __name__ == "__main__":
    unittest.main()
