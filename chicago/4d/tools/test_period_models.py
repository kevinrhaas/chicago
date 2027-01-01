#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""T-4271. Compare the downtown index to the independent dated and geometry records."""
import json
import unittest
from pathlib import Path

from shapely.geometry import Polygon, box

from test_prairie_loans import placed, street_layers
from period_models import TARGET, VISIT, model_footprint, period_evidence, period_models, review_site

ROOT = Path(__file__).resolve().parents[1]


def load(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


class PeriodModelTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.scene = load(f"data/scenes/{VISIT}.json")
        cls.index = load(f"data/sidecars/{VISIT}/index.json")
        cls.rows = load("data/traces/fairgrounds/1893/prairie-models.json")["models"]
        cls.timeline = {r["id"]: r for r in load("data/traces/structure_lifetimes.json")["houses"]}

    def test_dated_houses_keep_their_individual_sidecars(self):
        entries = self.index["structures"]
        self.assertEqual(4, len(entries))
        self.assertEqual({r["id"] for r in entries}, set(self.scene["structure_ids"]))
        self.assertNotIn("dated_models", self.index)
        for entry in entries:
            sid = entry["id"]
            self.assertEqual("asset", self.timeline[sid]["july_1893"])
            self.assertEqual(f"sidecars/{VISIT}/{sid}.json", entry["sidecar"])
            sidecar = load("data/" + entry["sidecar"])
            self.assertEqual(entry["asset"], sidecar["asset"])
            self.assertEqual(TARGET.isoformat(), sidecar["target_date"])
            self.assertNotIn("model_reuse", sidecar)
            if sid == "glessner_house":
                self.assertIn("/pre-v4/", sidecar["asset"])

    def test_source_identity_placement_and_scope(self):
        home = load("data/sidecars/1904/index.json")
        self.assertNotIn("context_models", home)
        assets = {r["id"]: r["asset"] for r in home["structures"]}
        web = load("assets/manifest.web.json")["masters"]
        models = self.index["context_models"]
        self.assertEqual(161, len(models))
        self.assertEqual([r["id"] for r in self.rows], [m["id"] for m in models])
        ids = {m["id"] for m in models}
        self.assertIn("spalding_house_1637_prairie", ids)
        self.assertIn("marshall_field_house_1905_prairie_conservatory", ids)
        self.assertTrue(ids.isdisjoint({
            "house_1613_prairie", "house_1615_prairie", "glessner_lee_house_1700_prairie",
            "george_glessner_house_1706_prairie", "marshall_field_jr_house_1919_prairie",
            "reid_house_2013_prairie", "robbins_house_2126_prairie",
        }))
        self.assertEqual(len(models), len(ids))
        self.assertTrue(ids.isdisjoint(self.scene["structure_ids"]))
        self.assertTrue(ids.issubset(self.index["excluded_by_scope"]))
        self.assertEqual({k for k, v in self.timeline.items() if v["july_1893"] == "context"}
                         - {"sears_meeker_house_1815_prairie"}, ids.intersection(self.timeline))
        offsets = {
            "pullman_house_1729_prairie_conservatory": .09, "pullman_lodge_1800_calumet": -.002,
            "house_2011_prairie": -.05, "house_2027_prairie": .07,
            "stone_house_2035_prairie": -.01,
            "house_209_e16th": -2.9, "house_213_e18th": -1.45,
            **{f"house_{n}_e20th": -1.43 for n in (213, 215, 217)},
        }
        east = {"house_1836_calumet_coach_house": .27, "shed_1834_1900_prairie": .34}
        for model, row in zip(models, self.rows):
            sid = model["id"]
            with self.subTest(sid=sid):
                source = load(f"data/sidecars/1904/{sid}.json")
                self.assertEqual(assets[sid], model["asset"])
                self.assertIn(model["asset"].removeprefix("gltf/"), web)
                self.assertEqual("reconstructed_1893", model["phase"])
                self.assertEqual("reconstructed", model["grade"]["value"])
                self.assertEqual(VISIT, model["scene"])
                self.assertEqual(TARGET.isoformat(), model["target_date"])
                self.assertEqual({"scene": "1904", "phase": source["phase"], "address": row["address"]},
                                 model["model_reuse"])
                self.assertEqual([], model["residents"])
                self.assertEqual({}, model["attributes"])
                for key in ("lodging", "documented_range", "change_note", "aka", "research_note"):
                    self.assertNotIn(key, model)
                self.assertEqual(row["note"], model["history"])
                self.assertEqual(source["footprint"]["polygon"], model["footprint"]["polygon"])
                self.assertEqual("reconstructed", model["footprint"]["confidence"])
                before, after = source["placement"], model["placement"]
                for key in ("vertical_anchor", "walk_surface_m"):
                    self.assertEqual(before[key], after[key])
                if not row.get("face_yard"):
                    self.assertEqual(before["rotation_deg"], after["rotation_deg"])
                    self.assertAlmostEqual(before["local_e"] + east.get(sid, 0), after["local_e"], places=3)
                    self.assertAlmostEqual(before["local_n"] + offsets.get(sid, 0), after["local_n"], places=3)
                if sid in offsets or sid in east or row.get("face_yard"):
                    self.assertEqual(row["placement_note"], after["position_note"])
        names = {m["id"]: m["name"] for m in models}
        self.assertEqual("1936 Prairie Avenue", names["house_1918_prairie"])
        self.assertEqual("2013 Indiana", names["house_2013_indiana"])

    def test_railway_lots_and_both_pullman_grounds(self):
        sites = {m["id"]: m for m in self.index["context_models"]}
        for owner, number in (("spalding", 1637), ("hibbard", 1701), ("kellogg", 1709), ("dexter", 1721)):
            site = sites[f"{owner}_house_{number}_prairie_coach_house"]
            self.assertTrue({"robinson_1886_chicago_plate_10", "greeley_carlson_1891_92_volume_1",
                             "chicago_blue_book_1893", "sanborn_1911_chicago_v3_sheet_20"}
                            <= set(site["citation_ids"]))
        self.assertIn("inland_architect_1891_06_dexter_plate",
                      sites["dexter_house_1721_prairie_frame_house"]["citation_ids"])

        north = ["pullman_house_1729_prairie_" + suffix for suffix in ("conservatory", "ranges")]
        south = ["pullman_glasshouse_1800_calumet_" + suffix
                 for suffix in ("pavilion", "north", "east", "east_end")] + ["pullman_lodge_1800_calumet"]
        for sid in north + south:
            evidence = sites[sid]["citation_ids"]
            self.assertIn("rand_mcnally_1893_guide_prairie_avenue_text", evidence)
            self.assertIn("inland_1894_pullman_palm_house_stable" if sid in north
                          else "inland_1894_pullman_conservatory", evidence)
        garden = sites[south[0]]["footprint"]["additional_polygons"]
        self.assertEqual(["transept", "pier_0", "return_0", "pier_1", "return_1"],
                         [r["id"] for r in garden])
        returns = [Polygon(r["polygon"]) for r in garden if r["id"].startswith("return_")]
        self.assertAlmostEqual(4.1, returns[0].distance(returns[1]))
        # The stable and service range do not form one continuous wall.
        stable = sites[north[1]]
        parts = stable["footprint"]["additional_polygons"]
        self.assertEqual(["r4", "r2"], [part["id"] for part in parts])
        main = Polygon(stable["footprint"]["polygon"])
        wing, service = (Polygon(p["polygon"]) for p in parts)
        self.assertTrue(main.touches(wing))
        self.assertGreater(wing.distance(service), 20)
        row = next(r for r in self.rows if r["id"] == stable["id"])
        with self.assertRaisesRegex(ValueError, "occupied wings"):
            model_footprint({**row, "occupied_parts": ["r4"]}, load(f"data/sidecars/1904/{north[1]}.json"))

    def test_cross_street_flights_and_rear_ranges(self):
        sites = {m["id"]: m for m in self.index["context_models"]}
        _, walks = street_layers(load(f"data/context/{VISIT}.json"))
        # Tread extents in the measured 10 cm grids. Both flights extend
        # across the public walk when placed on the later survey line.
        for sid, stairs in (("house_209_e16th", box(9.6, .9, 12.3, 2.7)),
                            ("house_213_e18th", box(17.1, .9, 19.8, 2.7))):
            before = load(f"data/sidecars/1904/{sid}.json")["placement"]
            self.assertGreater(placed(stairs, before).intersection(walks).area, 1.5)
            self.assertGreater(placed(stairs, sites[sid]["placement"]).distance(walks), .48)
        # Keep the bay and all the solid rear wings, leaving the gaps
        # between ranges open. Porches have their own walking surfaces.
        for sid, parts in {
            "house_1601_prairie": ["wing"],
            "house_209_e16th": ["r2", "r3", "r4", "r5"],
            "house_213_e18th": ["r2", "r3", "r4", "r5", "r6"],
            "house_1821_indiana": ["r2"],
            "house_1901_indiana": ["r2"],
            "house_1909_indiana": ["r2"],
            "doane_house_1827_prairie_coach_house": ["r2", "r3"],
            "house_1836_calumet_coach_house": ["r2", "r3"],
            "first_presbyterian_church_2029_indiana_dwelling": ["r2"],
            "livery_2129_indiana": ["r2", "r3"],
        }.items():
            wings = sites[sid]["footprint"]["additional_polygons"]
            self.assertEqual(parts, [part["id"] for part in wings], sid)
        self.assertEqual("1907 Indiana", sites["house_1901_indiana"]["name"])
        for sid in ("house_1601_prairie", "house_1819_indiana", "house_1821_indiana", "house_1901_indiana"):
            self.assertIn("blue_book_1893_downtown_addresses", sites[sid]["citation_ids"])
        self.assertIn("chicago_telephone_1892_downtown", sites["livery_2129_indiana"]["citation_ids"])
        self.assertTrue(sites.keys().isdisjoint({"house_1604_prairie", "house_1708_prairie", "house_2005_prairie"}))

    def test_east_22nd_yard_entrance(self):
        sid = "house_212_e22nd"
        self.assertEqual([sid], [row["id"] for row in self.rows if row.get("face_yard")])
        before = load(f"data/sidecars/1904/{sid}.json")["placement"]
        sites = self.index["context_models"] + [load("data/" + s["sidecar"]) for s in self.index["structures"]]
        walls = {s["id"]: placed(Polygon(s["footprint"]["polygon"]), s["placement"]) for s in sites}
        house = next(s for s in sites if s["id"] == sid)
        after = house["placement"]
        old = placed(Polygon(house["footprint"]["polygon"]), before)
        self.assertLess(walls[sid].hausdorff_distance(old), .00001)
        self.assertAlmostEqual(before["rotation_deg"] - after["rotation_deg"], 180)
        # Actual tread bounds in GLB metres. The draft west flight enters
        # the corner building. The east flight clears every other building.
        stairs = box(9.99, 13.542, 12.39, 15.342)
        self.assertGreater(placed(stairs, before).intersection(walls["corner_block_2133_indiana"]).area, 2)
        flight = placed(stairs, after)
        self.assertGreater(flight.centroid.x, old.bounds[2])
        for key, wall in walls.items():
            if key != sid:
                self.assertTrue(flight.disjoint(wall), key)

    def test_model_references(self):
        refs = self.index["model_sources"]
        keys = {k for row in self.rows for k in row["source_ids"]}
        self.assertEqual(keys, set(refs))
        sources = {key: load(f"data/sources/{key}.json") for key in keys}
        for key, source in sources.items():
            self.assertEqual(key, refs[key]["source_id"])
            self.assertEqual(source["citation"], refs[key]["citation"])
            self.assertEqual(source.get("url"), refs[key]["url"])
        for model, row in zip(self.index["context_models"], self.rows):
            self.assertEqual(row["source_ids"], model["citation_ids"])
            self.assertEqual(row["source_ids"], model["footprint"]["sources"])
            self.assertTrue(any(period_evidence(sources[k]) for k in row["source_ids"]), row["id"])

    def test_chronology_and_reuse_guards(self):
        for sid, history in self.timeline.items():
            if history["july_1893"] != "context" or sid == "sears_meeker_house_1815_prairie":
                with self.assertRaises(ValueError, msg=sid):
                    review_site({"address": str(history["address"])}, {"id": sid}, history)
        item = {"address": "1609"}
        record = {"id": "house_1609_prairie"}
        history = self.timeline[record["id"]]
        review_site(item, record, history)
        for key, value in (("standing_by", 1894), ("construction_years", [1892, 1894]),
                           ("loss_years", [1892, 1893]), ("address", 1611)):
            with self.assertRaises(ValueError, msg=key):
                review_site(item, record, {**history, key: value})
        with self.assertRaises(ValueError):
            review_site(item, {**record, "built": {"value": "1894"}}, history)
        with self.assertRaises(ValueError):
            review_site({**item, "north_offset_m": 2}, record, history)
        with self.assertRaisesRegex(ValueError, "alley clearance"):
            review_site({**item, "east_offset_m": .27, "placement_note": "test"}, record, history)
        for when in ("1893-07-02", "1904", "1911", "accessed 2026-10-17", "undated"):
            self.assertFalse(period_evidence({"date": when, "verified": True}))
        self.assertFalse(period_evidence({"date": "1887-01-02", "verified": False}))
        for scene in ({"id": "1893"}, {"id": "1904"}, {"id": VISIT, "structure_ids": []}):
            self.assertEqual({}, period_models(scene, [], {}, None, None, ROOT))


if __name__ == "__main__":
    unittest.main()
