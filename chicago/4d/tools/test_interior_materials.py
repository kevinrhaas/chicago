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
        self.assertEqual(M.master_faults(self.lib), [])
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
            # T-4115: every material is live; one is made pending again here, with no reason
            g = ms['glass']
            g.update(status='pending', pending='', source=None)
            g.pop('maps')
        self.assertTrue(any('no reason' in f for f in faults(unreasoned)))

        def not_cc0(ms, lib):
            ms['brick']['source']['license'] = 'CC BY 4.0'
        self.assertTrue(any('not CC0' in f for f in faults(not_cc0)))

        def uncited(ms, lib):
            ms['cast_iron']['albedo']['references'] = ['a_chart_nobody_recorded']
        self.assertTrue(any('does not hold' in f for f in faults(uncited)))

    def test_a_candidate_is_named_by_its_page_and_says_whether_its_licence_was_read(self):
        lib = copy.deepcopy(self.lib)
        for m in lib['materials']:
            if m.get('candidate'):
                self.assertEqual(m['status'], 'pending', m['id'])
                self.assertIsNone(m.get('source'), m['id'])
        # The committed library may hold no candidate (each is promoted once its page is read),
        # so the check is shown on one put on a pending material here.
        ms = {m['id']: m for m in lib['materials']}
        # T-4115: every material is live; glass is made pending again for the check
        ms['glass'].update(status='pending', pending='a candidate in this test', source=None)
        ms['glass'].pop('maps')
        pending = next(m for m in lib['materials'] if m['status'] == 'pending')
        pending['candidate'] = {'site': 'ambientcg', 'asset': 'TestScan001',
                                'url': 'https://ambientcg.com/view?id=TestScan001', 'license_read': False}
        self.assertEqual(M.library_faults(lib), [])
        ms['brick']['candidate'] = dict(pending['candidate'])
        self.assertTrue(any('brick: live, yet it still names a candidate' in f for f in M.library_faults(lib)))
        del ms['brick']['candidate']
        pending['candidate']['url'] = 'https://example.com/a/' + pending['candidate']['asset']
        del pending['candidate']['license_read']
        faults = M.library_faults(lib)
        self.assertTrue(any('candidate is not a Poly Haven or ambientCG asset page' in f for f in faults), faults)
        self.assertTrue(any('whether its licence was read' in f for f in faults), faults)

    def test_derive_writes_masters_only_from_a_cc0_source_and_check_holds_them(self):
        """--derive over synthetic originals in a temporary tree; a candidate is never derived."""
        with tempfile.TemporaryDirectory() as td:
            root, orig = Path(td) / 'tree', Path(td) / 'originals'
            (root / 'interiors' / 'materials').mkdir(parents=True)
            (orig / 'polyhaven').mkdir(parents=True)
            lib = copy.deepcopy(self.lib)
            write = lambda: (root / 'interiors' / 'materials' / 'library.json').write_text(json.dumps(lib))  # noqa: E731
            write()
            # the committed library's derived materials need their originals, which are kept out of the tree
            if any(isinstance((m.get('source') or {}).get('treat'), dict) for m in lib['materials']):
                with self.assertRaises(SystemExit):
                    M.derive(orig, root)
            # each made a candidate again (its page unread): nothing is written
            # the painted materials (T-4115) are another test's: pending here
            lib.pop('classes', None)
            for m in lib['materials']:
                if (m.get('source') or {}).get('site') == M.PROCEDURAL:
                    m.update(status='pending', pending='painted, in another test', source=None)
                    m.pop('maps')
            for m in lib['materials']:
                src = m.get('source') or {}
                if isinstance(src.get('treat'), dict):
                    m.update(status='pending', pending='a candidate in this test', source=None,
                             candidate={k: src[k] for k in ('site', 'asset', 'url', 'treat')} | {'license_read': False})
                    m.pop('maps')
            write()
            self.assertEqual(M.library_faults(lib), [])  # brick and cast iron read where they stand
            self.assertEqual(M.derive(orig, root), [])  # candidates only: nothing is written
            self.assertFalse((root / 'assets').exists())
            pine = next(m for m in lib['materials'] if m['id'] == 'pine_boards')
            flat((150, 110, 70)).save(orig / 'polyhaven' / 'test_boards_diff_1k.jpg')
            flat((128, 128, 255)).save(orig / 'polyhaven' / 'test_boards_nor_gl_1k.jpg')
            Image.new('L', (64, 64), 180).save(orig / 'polyhaven' / 'test_boards_rough_1k.jpg')
            pine.update(status='live', tile_m=[2.0, 2.0],
                        source={'site': 'polyhaven', 'asset': 'test_boards', 'url': 'https://polyhaven.com/a/test_boards',
                                'license': 'CC0 1.0', 'treat': {'desat': 0.3, 'gain': 1.35, 'flatten': 0.2}},
                        maps={k: f'assets/textures/interiors_cc0/masters/pine_boards/pine_boards_{k}.jpg' for k in M.MAPS})
            pine.pop('pending')
            pine.pop('candidate')
            write()
            self.assertEqual(M.derive(orig, root), ['pine_boards'])
            rec = json.loads((root / 'assets/textures/interiors_cc0/masters/pine_boards/material.json').read_text())
            self.assertEqual(sorted(rec['source']['originals_sha256']),
                             ['test_boards_diff_1k.jpg', 'test_boards_nor_gl_1k.jpg', 'test_boards_rough_1k.jpg'])
            self.assertEqual(Image.open(root / pine['maps']['basecolor']).size, (1024, 1024))
            self.assertEqual(Image.open(root / pine['maps']['roughness']).size, (512, 512))
            self.assertEqual(M.master_faults(lib, root), [])
            self.assertEqual(M.refusals(pine, M.measure(root / pine['maps']['basecolor']), lib), [])
            # a master edited after it was derived is refused
            flat((40, 30, 20), 1024).save(root / pine['maps']['basecolor'], 'JPEG')
            self.assertTrue(any('not the bytes its material.json records' in f for f in M.master_faults(lib, root)))
            # a derived master with no treat named, and a source that is not CC0, are refused
            del pine['source']['treat']
            self.assertTrue(any('names no treat' in f for f in M.library_faults(lib, root)))
            pine['source'].update(treat={}, license='CC BY 4.0')
            write()
            with self.assertRaises(SystemExit):
                M.derive(orig, root)

    def test_generate_paints_masters_only_for_a_procedural_source_and_check_holds_them(self):
        """T-4115: --generate in a temporary tree; a painted source must name its generator, recipe and licence."""
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            (root / 'interiors' / 'materials').mkdir(parents=True)
            lib = copy.deepcopy(self.lib)
            lib['materials'] = [m for m in lib['materials'] if m['id'] in ('glass', 'slate')]
            (root / 'interiors' / 'materials' / 'library.json').write_text(json.dumps(lib))
            self.assertEqual(sorted(M.generate(root)), ['glass', 'slate'])
            slate = next(m for m in lib['materials'] if m['id'] == 'slate')
            self.assertEqual(Image.open(root / slate['maps']['basecolor']).size, (512, 512))   # a dressing material
            glass = next(m for m in lib['materials'] if m['id'] == 'glass')
            self.assertEqual(Image.open(root / glass['maps']['basecolor']).size, (1024, 1024))  # a room material
            self.assertEqual(M.master_faults(lib, root), [])
            for m in lib['materials']:
                self.assertEqual(M.refusals(m, M.measure(root / m['maps']['basecolor']), lib), [], m['id'])
            # the committed masters are the bytes the generator paints (deterministic)
            for m in lib['materials']:
                for k in M.MAPS:
                    self.assertEqual((root / m['maps'][k]).read_bytes(), (M.ROOT / m['maps'][k]).read_bytes(), f"{m['id']} {k}")
            rec = json.loads((root / slate['maps']['basecolor']).parent.joinpath('material.json').read_text())
            self.assertEqual(rec['source']['recipe'], 'slate')
            self.assertEqual(rec['confidence'], 'reconstructed')
            # an edited master, another seed, a missing generator and a borrowed licence are refused
            flat((40, 40, 40), 512).save(root / slate['maps']['basecolor'], 'JPEG')
            self.assertTrue(any('not the bytes its material.json records' in f for f in M.master_faults(lib, root)))
            slate['source']['seed'] += 1
            self.assertTrue(any('another recipe or seed' in f for f in M.master_faults(lib, root)))
            slate['source'].update(generator='tools/somewhere_else.py', license='CC0 1.0', recipe='marble')
            faults = M.procedural_faults(slate)
            self.assertTrue(any('does not name tools/interior_procedural.py' in f for f in faults), faults)
            self.assertTrue(any("recipe 'marble'" in f for f in faults), faults)
            self.assertTrue(any('licence is not' in f for f in faults), faults)

    def test_the_dressing_kit_classes_and_trim_sheet_are_held_to_the_library(self):
        """T-4115: every material the dressing kit names is in the library; the trim sheet is the room's."""
        lib = copy.deepcopy(self.lib)
        kit = json.loads(M.DRESSING_KIT.read_text())
        self.assertEqual(kit['materials_wanted'], {}, 'the dressing kit wants nothing the library lacks')
        live = {m['id'] for m in M.live(lib)}
        self.assertTrue(M.kit_names(kit) <= live, M.kit_names(kit) - live)
        lib['materials'] = [m for m in lib['materials'] if m['id'] != 'willow']
        self.assertTrue(any('names willow' in f for f in M.library_faults(lib)))
        lib = copy.deepcopy(self.lib)
        lib['trim_sheet']['bands'][-1]['material'] = 'brass'
        faults = M.library_faults(lib)
        self.assertTrue(any('band brass is not a room material' in f for f in faults), faults)
        lib = copy.deepcopy(self.lib)
        lib['classes']['textile'] = 'wool_blanket'
        self.assertTrue(any('textile is drawn as wool_blanket' in f for f in M.library_faults(lib)))


if __name__ == '__main__':
    unittest.main(verbosity=1)
