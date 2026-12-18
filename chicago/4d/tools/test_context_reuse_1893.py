#!/usr/bin/env python3
"""Run with python3 tools/test_context_reuse_1893.py."""
import unittest
from unittest.mock import patch

import context_reuse_1893 as reuse


FIRE = {"zones": [{"id": "area", "local": [(0, 0), (8, 0), (8, 8), (0, 8)]}],
        "spared": [{"id": "tower", "local": [4, 4], "r_m": 1}]}


def part(e, bearing=0):
    return dict(e=e, n=4, width_m=2, depth_m=4, eave_m=8, bearing_deg=bearing)


def record(group, e, src=0, rule=0, height=8):
    return [group, src, rule, 0, 0, 0, e, 4, 2, 4, height, 0]


def report(*rows, **opts):
    context = {
        "sheet_sources": {"r10": "robinson_1886_chicago_plate_10", "20": "sanborn_1911_chicago_v3_sheet_20"},
        "fields": {"buildings": "group src rule lod material roof e n width_m depth_m eave_m bearing_deg".split()},
        "enums": {"src": ["r10", "project", "20"], "rule": ["dwelling_masonry", "wing"],
                  "lod": ["a row of lots"], "material": ["brick"], "roof": ["hip"]},
        "buildings": rows,
    }
    with patch.object(reuse, "read", side_effect=[FIRE, context]):
        return reuse.query(years=(1904,), rows=12, **opts)["sample"]


class ContextReuse(unittest.TestCase):
    def test_robinson_readings_link_only_to_compiled_july_envelopes(self):
        rows = reuse.query(years=(1904,), outside=True, medium=True, pre1893_plan=True, rows=20)["sample"]
        reuse.annotate_plans(rows, reuse.read(reuse.ROOT / "data/context/1893_downtown.json"))
        indexed = {r["id"]: r["review"] for r in rows}
        groups = {63: 0, 68: 0, 70: 0, 71: 0, 72: 2, 75: 18, 76: 8}
        self.assertEqual({key: len(r["context_ids"]) for key, r in indexed.items()},
                         {f"context1904:r10:{k}": v for k, v in groups.items()})
        self.assertEqual(len({sid for r in indexed.values() for sid in r["context_ids"]}), 28)
        self.assertEqual(indexed["context1904:r10:71"]["reading"], "railway")

    def test_plans_touching_and_rotated(self):
        plans = reuse.rectangles([part(4), part(9), part(9.5), part(9.5, 90)])
        labels, spared = reuse.exposure(FIRE, plans)
        self.assertEqual(labels, [[("area", "inside")], [("area", "edge")], [], [("area", "edge")]])
        self.assertEqual(spared, [["tower"], [], [], []])
        with self.assertRaises(ValueError):
            reuse.rectangles([{**part(4), "width_m": 0}])

    def test_spared_marker_does_not_exempt_a_generated_lot(self):
        subject = record(0, 4, src=1)
        hit, = report(subject)
        self.assertEqual(hit["near_spared_property"], ["tower"])
        self.assertEqual(hit["fire"], "inside")
        self.assertEqual(report(subject, outside=True), [])

    def test_retain_wing_and_require_whole_plan(self):
        lot = record(1, 11), record(1, 9, rule=1, height=18)
        hit, = report(*lot, medium=True)
        self.assertEqual(len(hit["parts"]), 2)
        self.assertEqual(hit["fire"], "edge_or_mixed")
        self.assertEqual(report(*lot, outside=True), [])
        self.assertEqual(report(*lot, bounds=(9, 0, 15, 8)), [])
        self.assertEqual(report(lot[1], medium=True), [])

    def test_separate_projected_rows_and_source_years(self):
        rows = [record(0, 4, src=1), record(0, 20, src=1), record(3, 9), record(3, 9, src=2)]
        self.assertEqual(len({b["id"] for b in report(*rows)}), 4)
        hit, = report(*rows, pre1893_plan=True)
        self.assertEqual(hit["tier"], "robinson_1886")
        self.assertEqual(len(hit["parts"]), 1)

    def test_sheet_informed_kit_has_no_inherited_plan(self):
        buildings = [{"id": "a", **part(4)}, {"id": "b", **part(5), "sanborn": "building1"}]
        rows = list(reuse.lots({"buildings": buildings}, 1871))
        self.assertEqual([row[1] for row in rows], ["generated_kit", "sheet_informed_kit"])
        self.assertEqual(report(record(1, 10, height=16), medium=True), [])
        self.assertEqual(len(report(record(1, 10, height=5.5), medium=True)), 1)


if __name__ == "__main__":
    unittest.main()
