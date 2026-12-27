#!/usr/bin/env python3
"""The Unreal web slice's rules that need no engine: surfaces, light, Nanite, doubled street strips, pairs."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SLICE = ROOT / 'renderers/unreal/web_slice'
sys.path.insert(0, str(SLICE))
import slice_rules as rules  # noqa: E402

try:
    import numpy as np
    import seams
except ImportError:
    np = None
try:
    from PIL import Image
    import compose_pair
    import run_slice
except ImportError:
    Image = None


class Surfaces(unittest.TestCase):
    def test_every_street_surface_of_the_1904_grid_has_a_detail_set(self):
        for name, want in {'street-grid-carriageway-vitrified_brick': 'paving_brick',
                           'street-grid-carriageway-sheet_asphalt2': 'asphalt',
                           'street-grid-carriageway-macadam1': 'macadam',
                           'street-grid-alley-earth_and_cinders': 'cinders',
                           'street-grid-curb-sandstone_curbstone': 'sandstone',
                           'street-grid-curb-face': 'sandstone',
                           'street-grid-walk-portland_cement_walk1': 'cement'}.items():
            self.assertEqual(rules.street_surface(name), want, name)
            self.assertIn(want, rules.DETAIL_SETS)
        self.assertIsNone(rules.street_surface('street-grid-carriage-posts'))
        self.assertIsNone(rules.street_surface('back-yards-cement'))

    def test_a_figure_only_where_the_name_states_the_stuff(self):
        self.assertEqual(rules.flat_surface('draft_brick', False), 'brick')
        self.assertEqual(rules.flat_surface('k12_slate', False), 'slate')
        self.assertEqual(rules.flat_surface('draft_stone', False), 'stone')
        for name in ('draft_roof', 'draft_cornice', 'draft_trim', 'sash', 'brick_unit_body', 'k12_brick_paving'):
            self.assertIsNone(rules.flat_surface(name, False), name)
        self.assertIsNone(rules.flat_surface('brick', True), 'a wall with its own map keeps it')

    def test_a_pale_wall_takes_less_of_the_figure(self):
        self.assertEqual(rules.pale_share((0.3, 0.12, 0.08)), 1.0)
        self.assertLess(rules.pale_share((0.8, 0.78, 0.72)), 0.5)
        self.assertGreater(rules.pale_share((1, 1, 1)), 0.3)

    def test_a_painted_contact_shadow_is_told_from_a_tree(self):
        self.assertTrue(rules.is_contact_patch('street-trees__MeshBasicMaterial_22__2'))
        self.assertTrue(rules.is_contact_patch('street-trees__street-trees__MeshBasicMaterial_22__2'))
        self.assertFalse(rules.is_contact_patch('street-trees__MeshStandardMaterial_20__0'))
        self.assertFalse(rules.is_contact_patch('street-furniture__MeshBasicMaterial_3__1'))

    def test_names(self):
        self.assertTrue(rules.is_leaf('timber-leaves') and rules.is_leaf('glessner_vines'))
        self.assertFalse(rules.is_leaf('door_leaf'))
        self.assertTrue(rules.is_lawn('street-grid-parkway-grass_plat'))
        self.assertFalse(rules.is_lawn('turf_blade_dark'))
        self.assertTrue(rules.is_glass_name('k12_glass'))
        for name, soft in (('turf_blade_middle', True), ('glessner_vines', True), ('k13_foliage', True),
                           ('lawn', False), ('door_leaf', False), ('door_leaf_varnish', False), ('granite', False)):
            self.assertEqual(rules.is_soft(name), soft, name)

    def test_detail_sets_are_in_the_repository_with_a_recorded_licence(self):
        licences = (ROOT / 'assets/LICENSES.md').read_text()
        for role, rel in rules.DETAIL_SETS.items():
            self.assertIn(role, rules.DETAIL)
            self.assertTrue((ROOT / 'assets/textures' / rel / 'material.json').exists(), rel)
            self.assertIn(rel.split('/')[0], licences)

    @unittest.skipUnless(Image, 'needs Pillow')
    def test_surface_specs_name_real_files_and_true_sizes(self):
        with tempfile.TemporaryDirectory() as d:
            run_slice.write_surface_pbr(Path(d))
            specs = json.loads((Path(d) / 'surface_pbr.json').read_text())
        self.assertEqual(set(specs), set(rules.DETAIL_SETS))
        for spec in specs.values():
            for key in ('basecolor', 'normal', 'orm'):
                self.assertTrue(Path(spec[key]).exists())
            self.assertEqual(spec['normal_kind'] == 'normal_gl', '_normal_gl' in spec['normal'])
            self.assertTrue(0 < spec['mean_luminance'] < 1 and 0 < spec['mean_roughness'] < 1)


class Light(unittest.TestCase):
    def test_exposure_follows_the_sun(self):
        evs = [rules.daylight(e)['ev100'] for e in (-10, -4, 0, 5, 15, 30, 63, 72)]
        self.assertEqual(evs, sorted(evs))

    def test_clear_july_morning(self):
        d = rules.daylight(62.94)
        self.assertTrue(90000 < d['ground_lux'] < 115000, d)     # a clear high sun and its sky
        self.assertTrue(14 < d['ev100'] < 15, d)
        self.assertAlmostEqual(d['ev100_max'] - d['ev100'], 0.5)
        self.assertAlmostEqual(d['ev100'] - d['ev100_min'], 1.5)

    def test_elevation_from_the_stamp(self):
        self.assertAlmostEqual(rules.sun_elevation({'sun': [0.3651, 0.8906, 0.2713]}), 62.94, 1)


class Nanite(unittest.TestCase):
    def test_one_see_through_slot_keeps_the_whole_mesh_off_nanite(self):
        self.assertTrue(rules.nanite_ok(['MI_Default_Opaque_DS', 'Glass', 'MI_Default_Mask_DS']))
        self.assertFalse(rules.nanite_ok(['MI_Default_Opaque_DS', 'MI_Default_Blend_DS']))
        self.assertFalse(rules.nanite_ok([]))


@unittest.skipUnless(np is not None, 'needs numpy')
class Seams(unittest.TestCase):
    @staticmethod
    def sheet(x0, x1, z0, z1, y=0.0, name='street-grid-carriageway-macadam'):
        p = np.array([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], float)
        return name, p, np.array([[0, 1, 2], [0, 2, 3]])

    def test_strip_on_a_road_goes_and_the_road_stays(self):
        found = seams.find_seams([self.sheet(0, 40, 0, 10), self.sheet(18, 22, 0, 10)])
        self.assertEqual([s['mesh'] for s in found], [1])

    def test_a_road_beside_or_above_another_stays(self):
        self.assertEqual(seams.find_seams([self.sheet(0, 40, 0, 10), self.sheet(40, 60, 0, 10)]), [])
        self.assertEqual(seams.find_seams([self.sheet(0, 40, 0, 10), self.sheet(5, 9, 0, 10, y=0.2)]), [])

    def test_two_copies_never_both_go(self):
        self.assertEqual(len(seams.find_seams([self.sheet(0, 20, 0, 10), self.sheet(0, 20, 0, 10)])), 1)

    def test_only_carriageways_are_judged(self):
        walk = self.sheet(2, 6, 0, 10, name='street-grid-walk-portland_cement_walk')
        self.assertEqual(seams.find_seams([self.sheet(0, 40, 0, 10), walk]), [])


@unittest.skipUnless(Image, 'needs Pillow')
class Pairs(unittest.TestCase):
    def test_a_view_without_its_unreal_picture_is_named(self):
        with tempfile.TemporaryDirectory() as t:
            root = Path(t)
            (root / 'views.json').write_text(json.dumps({'year': '1904', 'views': [{'view': 'front'}, {'view': 'great_arch'}]}))
            for v in ('front', 'great_arch'):
                (root / v).mkdir()
                Image.new('RGB', (160, 90), (200, 0, 0)).save(root / v / 'web.jpg')
            Image.new('RGB', (320, 180), (0, 0, 200)).save(root / 'front/unreal.png')
            written, missing = compose_pair.compose_views(root)
            self.assertEqual(missing, ['great_arch'])
            self.assertIn(root / 'sheet.jpg', written)
            pair = Image.open(root / 'front/pair.jpg')
            self.assertEqual(pair.size, (320, 90 + compose_pair.BAR))
            self.assertGreater(pair.getpixel((80, 100))[0], 150)
            self.assertGreater(pair.getpixel((240, 100))[2], 150)


if __name__ == '__main__':
    unittest.main()
