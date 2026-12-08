#!/usr/bin/env python3
"""T-4063: the interior material library's albedo gate refuses an out-of-range base colour.

    python3 tools/test_interior_materials.py

Every broken map here is written to a temporary directory, never to the tree (T-1336).
"""
import copy
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
from PIL import Image

import interior_materials as M


def flat(srgb, px=64):
    return Image.new('RGB', (px, px), tuple(srgb))


def scaled(path, k):
    """The map with its linear light multiplied by k, re-encoded to sRGB."""
    lin = M.LUT[np.asarray(Image.open(path).convert('RGB'))] * k
    srgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(np.clip(lin, 0, 1), 1 / 2.4) - 0.055)
    return Image.fromarray(np.clip(np.rint(srgb * 255), 0, 255).astype(np.uint8), 'RGB')


class AlbedoGate(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lib = M.load()
        cls.by_id = {m['id']: m for m in cls.lib['materials']}

    def test_the_committed_library_and_its_sheets_pass(self):
        self.assertEqual(M.library_faults(self.lib), [])
        refused, measured = M.gate(self.lib)
        self.assertEqual(refused, [])
        self.assertEqual(set(measured), {m['id'] for m in M.live(self.lib)})
        self.assertEqual(M.output_faults(self.lib, measured), [])

    def test_every_ticket_material_has_a_calibrated_range(self):
        for mid in M.REQUIRED:
            a, b = self.by_id[mid]['albedo']['mean_linear_luma']
            self.assertLess(a, b, mid)

    def test_a_darkened_brick_is_refused(self):
        brick = self.by_id['brick']
        dark = scaled(M.ROOT / brick['maps']['basecolor'], 0.15)
        why = M.refusals(brick, M.measure(dark), self.lib)
        self.assertTrue(any('below its calibrated range' in w for w in why), why)

    def test_a_white_cast_iron_is_refused(self):
        why = M.refusals(self.by_id['cast_iron'], M.measure(flat((252, 252, 252))), self.lib)
        self.assertTrue(any('above its calibrated range' in w for w in why), why)
        self.assertTrue(any('ceiling' in w for w in why), why)

    def test_a_plain_brick_red_in_range_passes(self):
        self.assertEqual(M.refusals(self.by_id['brick'], M.measure(flat((150, 105, 85))), self.lib), [])

    def test_a_mean_in_range_with_unphysical_texels_is_refused(self):
        # half near-black, half pale: the mean lands inside brick's range, the dark tail is not physical
        a = np.zeros((64, 64, 3), np.uint8)
        a[:, :32] = 8
        a[:, 32:] = 160
        stats = M.measure(Image.fromarray(a, 'RGB'))
        brick = self.by_id['brick']
        lo, hi = brick['albedo']['mean_linear_luma']
        self.assertTrue(lo <= stats['mean_linear_luma'] <= hi, stats)
        why = M.refusals(brick, stats, self.lib)
        self.assertTrue(any('floor' in w for w in why), why)

    def test_the_gate_refuses_a_darkened_map_in_a_library_tree(self):
        """The whole gate, over a copy of the library whose brick map is out of range."""
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            lib = copy.deepcopy(self.lib)
            brick = next(m for m in lib['materials'] if m['id'] == 'brick')
            src = M.ROOT / brick['maps']['basecolor']
            (root / 'maps').mkdir()
            scaled(src, 0.15).save(root / 'maps' / 'brick_basecolor.png')
            for m in M.live(lib):
                for k in M.MAPS:
                    if not (m['id'] == 'brick' and k == 'basecolor'):
                        p = root / 'maps' / f"{m['id']}_{k}.png"
                        Image.open(M.ROOT / m['maps'][k]).save(p)
                    m['maps'][k] = f"maps/{m['id']}_{k}.png"
            (root / 'interiors' / 'materials').mkdir(parents=True)
            (root / 'interiors' / 'materials' / 'library.json').write_text(json.dumps(lib))
            self.assertEqual(M.library_faults(lib, root), [])
            refused, _ = M.gate(lib, root)
            self.assertEqual(len(refused), 1, refused)
            self.assertIn('brick base colour', refused[0])
            self.assertEqual(M.check(root, root / 'out'), 1)

    def test_the_command_line_refuses_an_out_of_range_file(self):
        with tempfile.TemporaryDirectory() as td:
            dark, ok = Path(td) / 'dark.png', Path(td) / 'ok.png'
            flat((20, 14, 12)).save(dark)
            flat((150, 105, 85)).save(ok)
            tool = str(M.HERE / 'interior_materials.py')
            r = subprocess.run([sys.executable, tool, '--measure', str(dark), '--material', 'brick'],
                               capture_output=True, text=True)
            self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
            self.assertIn('REFUSED: brick base colour', r.stdout)
            r = subprocess.run([sys.executable, tool, '--measure', str(ok), '--material', 'brick'],
                               capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_the_library_check_refuses_what_would_weaken_the_gate(self):
        def faults(edit):
            lib = copy.deepcopy(self.lib)
            edit({m['id']: m for m in lib['materials']}, lib)
            return M.library_faults(lib)

        def widen(ms, lib):
            ms['brick']['albedo']['mean_linear_luma'] = [0.0, 1.0]
        self.assertTrue(any('not inside the dielectric band' in f for f in faults(widen)))

        def drop(ms, lib):
            lib['materials'] = [m for m in lib['materials'] if m['id'] != 'glass']
        self.assertTrue(any('glass is missing' in f for f in faults(drop)))

        def unreasoned(ms, lib):
            ms['glass']['pending'] = ''
        self.assertTrue(any('no reason' in f for f in faults(unreasoned)))

        def not_cc0(ms, lib):
            ms['brick']['source']['license'] = 'CC BY 4.0'
        self.assertTrue(any('not CC0' in f for f in faults(not_cc0)))

        def uncited(ms, lib):
            ms['cast_iron']['albedo']['references'] = ['a_chart_nobody_recorded']
        self.assertTrue(any('does not hold' in f for f in faults(uncited)))


if __name__ == '__main__':
    unittest.main(verbosity=1)
