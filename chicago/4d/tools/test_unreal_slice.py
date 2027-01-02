#!/usr/bin/env python3
"""The Unreal web slice's rules that need no engine: surfaces, light, Nanite, doubled street strips, pairs."""
import json
import math
import re
import sys
import struct
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
SLICE = ROOT / 'renderers/unreal/web_slice'
sys.path.insert(0, str(SLICE))
import ground_grain  # noqa: E402
import run_tiles  # noqa: E402
import shader_basin  # noqa: E402
import shader_fair93  # noqa: E402
import shader_run  # noqa: E402
import sky_picture  # noqa: E402
import slice_rules as rules  # noqa: E402
import web_basin  # noqa: E402
import web_fair93  # noqa: E402
import web_fronts  # noqa: E402
import web_photos  # noqa: E402
import web_paving  # noqa: E402
import web_south  # noqa: E402
import web_leaves  # noqa: E402
import web_light  # noqa: E402
import web_water  # noqa: E402
import web_relief  # noqa: E402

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
        # The marsh of 1835: blades and seed heads let the sun through, stems and flower heads do not.
        for name, thin in (('flora_leaf_fb16c96bea46', True), ('flora_sward_6068d5005851', True), ('flora_mask_a90b347bf640', True), ('flora-sward', True), ('flora_solid_2e74830fca62', False), ('street_grid_parkway_grass_plat', False)):
            self.assertEqual(rules.is_leaf(name), thin, name)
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


class YearSky(unittest.TestCase):
    def test_a_fair_sky_nobody_recorded_says_so(self):
        for scene in ({}, {'shown': None}, {'shown': {'weather': None}}, {'shown': {'weather': {'cloud': 'hail'}}}):
            named, sky, said_by = rules.sky_of(scene)
            self.assertEqual((named, sky), ('fair', rules.SKIES['fair']))
            self.assertTrue(said_by.startswith('nothing'))
        self.assertEqual(rules.sky_of({'shown': {'weather': {'cloud': 'fair'}}})[2], 'the export')

    def test_only_a_closed_sky_hides_the_sun(self):
        self.assertEqual([k for k, v in rules.SKIES.items() if v['hides_sun']], ['overcast'])
        self.assertTrue(all(v['cover'] < rules.SKIES['overcast']['cover'] for k, v in rules.SKIES.items() if k != 'overcast'))


class CaughtSky(unittest.TestCase):
    """A closed sky is drawn once at the import (tile_sky.py), and black is not taken for one (sky_picture.py)."""
    def picture(self, d, pixel):
        f, wide, high = Path(d) / 'T_Year_Sky.hdr', 64, 32
        line = b'\2\2' + bytes([0, wide]) + b''.join(bytes([128 + wide, v]) for v in pixel)
        f.write_bytes(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n' + f'-Y {high} +X {wide}\n'.encode() + line * high)
        return sky_picture.look(f)

    def test_a_sky_is_read_in_its_own_light(self):
        with tempfile.TemporaryDirectory() as d:
            got = self.picture(d, (128, 128, 192, 141))      # 128 * 2 ** (141 - 136)
        self.assertEqual((got['mean'], got['wrong']), ([4096.0, 4096.0, 6144.0], []))

    def test_black_is_no_sky(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertTrue(self.picture(d, (0, 0, 0, 0))['wrong'])

    def test_a_sky_with_clouds_is_caught_in_every_year(self):
        self.assertEqual({k: s['caught'] for k, s in rules.SKIES.items()}, {'clear': False, 'fair': True, 'broken': True, 'overcast': True})
        for year in ('1812', '1835', '1871', '1893', '1893_downtown', '1904', '1933'):
            for cloud in ('fair', 'broken', 'overcast'):
                self.assertTrue(rules.sky_of({'id': year, 'shown': {'weather': {'cloud': cloud}}})[1]['caught'], (year, cloud))

    def test_the_frame_is_renewed_with_the_step_that_catches_it(self):
        said, real = run_tiles.frame_digest(), run_tiles.tb.sha256
        try:
            run_tiles.tb.sha256 = lambda f: 'changed' if Path(f).name == 'tile_sky.py' else real(f)
            self.assertNotEqual(run_tiles.frame_digest(), said)
        finally:
            run_tiles.tb.sha256 = real


class YearExposure(unittest.TestCase):
    """A year has one exposure, from the sun's height and the web's grey card (web_light.py)."""

    def test_each_year(self):
        for sun, ev in ((54.7, 15.42), (43.2, 15.39), (62.2, 15.42), (62.9, 15.42), (70.5, 15.43), (15.4, 14.02)):
            self.assertAlmostEqual(web_light.exposure(sun, rules.daylight(sun)['ground_lux']), ev, 2, sun)

    def test_a_sun_no_card_was_measured_for(self):
        with self.assertRaises(ValueError):
            web_light.card(5)

    def test_a_web_that_lights_the_town_otherwise_stops_the_import(self):
        whole = web_light.SOURCE.read_text()
        for line, new in (('const BASE_EXPOSURE = 0.95;', 'const BASE_EXPOSURE = 1.1;'), ('const SUN_INTENSITY = 3.0;', 'const SUN_INTENSITY = 2.5;'),
                          ('const SUN_COLOR = new THREE.Color(0xfff2dc);', 'const SUN_COLOR = new THREE.Color(0xffffff);'), ('const SUN_INTENSITY = 3.0;', '')):
            with self.subTest(new), tempfile.TemporaryDirectory() as d:
                f = Path(d) / 'world.js'
                self.assertIn(line, whole)
                f.write_text(whole.replace(line, new))
                with self.assertRaises(ValueError):
                    web_light.read(f)

    def test_a_change_of_exposure_renews_the_frame(self):
        said, real = run_tiles.frame_digest(), run_tiles.tb.sha256
        try:
            run_tiles.tb.sha256 = lambda f: 'changed' if Path(f).name == 'web_light.py' else real(f)
            self.assertNotEqual(run_tiles.frame_digest(), said)
        finally:
            run_tiles.tb.sha256 = real


class YearPlants(unittest.TestCase):
    def test_every_plant_of_the_years_lets_light_through(self):
        for name in ('railway_tufts_0', 'railway-tufts'):
            self.assertEqual(rules.year_surface(name, 'M_Default_Mask_DS'), ('Card', True), name)
        for name in ('plant_crops_0', 'plant_flowers_0', 'plant_shrub_0', 'plant_weeds_0', 'hedge_near_0'):
            self.assertEqual(rules.year_surface(name, 'M_Default_Mask_DS'), ('Leaves', True), name)
        for name in ('fence_lath_0', 'signboard_timber_0', 'house_number_gilt_0', 'garden_beds_town_0'):
            self.assertEqual(rules.year_surface(name, 'M_Default_Mask_DS'), ('Mask', True), name)

    def test_a_near_tree_has_leaves_and_wood_on_one_sheet(self):
        self.assertEqual(rules.year_surface('timber_75298cc9e75d', 'M_Default_Mask_DS'), ('Tree', True))
        self.assertEqual(rules.year_surface('timber_leaves_054cfd0f03f9', 'M_Default_Mask_DS'), ('Crown', True))
        made = (ROOT / 'renderers/unreal/web_slice/tile_materials.py').read_text()
        for name in re.findall(r"KINDS\['(?:Tree|Crown)', True\] = make\('(\w+)'", made):
            self.assertIn('Leaves', name)      # or import_masters.py lets the crown thin out with the distance
        self.assertEqual(made.count("make('M_Year_Leaves_"), 2)
        web = ROOT / 'renderers/web/js'
        self.assertIn('const GRID = 4;', (web / 'tree-surface.js').read_text())
        fields = {int(n) for n in re.findall(r'treeAtlasUV\((\d+)', (web / 'trees.js').read_text())}
        self.assertEqual(fields, {14, 15})      # the trunk's bark and the plain white; leaves name their field by a variable
        for n in fields:
            self.assertGreaterEqual(n % 4 / 4, rules.TREE_WOOD[0])
            self.assertEqual(1 - n // 4 / 4, rules.TREE_WOOD[1])

    def test_a_strip_that_runs_out_has_a_soft_edge(self):
        for was in ('M_Default_Mask', 'M_Default_Mask_DS'):
            self.assertEqual(rules.year_surface('railway_cinders_softedge_0123456789ab', was), ('SoftEdge', was.endswith('_DS')))
        self.assertEqual(rules.year_surface('railway_cinders_0123456789ab', 'M_Default')[0], 'Opaque')

    def test_heads_wear_no_gloss_and_leaves_let_light_through(self):
        for name, was, want in (('flora_solid_2e74830fca62', 'M_Default_DS', ('Matt', True)), ('flora_sward_6068d5005851', 'M_Default_Mask_DS', ('Leaves', True)),
                                ('oak-boards_1', 'M_Default', ('Opaque', False)), ('oak-boards_1', 'M_Default_Mask', ('Mask', False)),
                                ('glass_1', 'M_Default_Blend_DS', ('Blend', True)), ('water_surface_1', 'M_Default', ('Water', True))):
            self.assertEqual(rules.year_surface(name, was), want)

    def test_a_petal_and_a_head_keep_their_hue(self):
        for c in ((0.42, 0.22, 0.08), (0.9, 0.67, 0.5), (0.2, 0.2, 0.2)):       # colours of the 1835 export's flowers and heads
            out = rules.passed_through(*c)
            for a, b in zip(out, c):
                self.assertAlmostEqual(a / out[0], b / c[0], places=6)

    def test_a_green_leaf_sends_on_a_yellower_light(self):
        r, g, b = rules.passed_through(0.1, 0.2, 0.05)
        self.assertGreater(r / b, 0.1 / 0.05)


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


class FairPaving(unittest.TestCase):
    """The 1893 pavings take every number from the web's own file (web_paving.py)."""
    def test_the_numbers_are_the_web_files_own(self):
        r, js = web_paving.read(), web_paving.SOURCE.read_text()
        self.assertEqual(set(r['stone_m']), {'asphalt', 'macadam', 'gravel', 'worn'})
        for k, v in r['stone_m'].items():
            self.assertIn(f'{k}: {v}', js)
        self.assertEqual(len(r['trod']), js.count('{ id: '))
        self.assertTrue(all(0 < share <= 1 for _, share in r['trod']))
        self.assertEqual(web_paving.stone(r, 'path'), (0.0, 0.0))        # laid without stones or tread

    def test_the_shader_is_whole_and_in_unreals_words(self):
        code = web_paving.code(web_paving.read())
        self.assertEqual(code.count('{'), code.count('}'))
        self.assertEqual(code.count('('), code.count(')'))
        for glsl in ('vec2', 'vec3', 'fract(', 'mix(', '$', '`', 'float2(0.0)', 'diffuseColor', 'fwidth', 'vMapUv', 'fairBoardAxis'):
            self.assertNotIn(glsl, code)

    def test_a_boardwalk_shows_its_boards_and_nothing_else_does(self):
        self.assertEqual([web_paving.boards(k) for k in ('plank_ew', 'plank_ns', 'asphalt', 'edging', 'path')], [1.0, 2.0, 0.0, 0.0, 0.0])
        self.assertIn('dot(Px, axis) * 52.0 / 8.0', web_paving.planked(web_paving.read()))      # 52 boards in the web's eight metres

    def test_a_number_that_has_moved_stops_the_import(self):
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'fair-paving-1893.js'
            f.write_text(web_paving.SOURCE.read_text().replace('grit*.54', 'grit*GRIT'))
            with self.assertRaises(ValueError):
                web_paving.read(f)

    def test_a_street_of_the_fair_wears_it(self):
        self.assertEqual(rules.year_surface('fair_street_2a31a572f375', 'M_Default_Opaque'), ('FairStreet', False))
        self.assertEqual(rules.year_surface('street-grid-walk', 'M_Default_Opaque'), ('Opaque', False))


class GroundGrain(unittest.TestCase):
    """The fine grain on a tile's own ground comes out of the web's functions, at the web's strength."""

    def test_the_strengths_are_read_from_the_shaders(self):
        import ground_grain
        n = ground_grain.numbers()
        self.assertEqual(sorted(n), ['grass', 'grit'])
        for one in n.values():
            self.assertTrue(0 < one['tone'] < 1 and 0 < one['relief'] <= 1, one)

    def test_a_number_that_moved_stops_the_import(self):
        import ground_grain
        with tempfile.TemporaryDirectory() as d:
            for f in ('streets.js', 'terrain.js'):
                (Path(d) / f).write_text((ground_grain.WEB / f).read_text().replace('chiGrain, mix(', 'chiGrain, mox('))
            with self.assertRaisesRegex(ValueError, 'streets.js.*0 times'):
                ground_grain.numbers(d)

    def test_a_tiles_ground_has_its_own_surface(self):
        for was, want in (('MI_Opaque', 'Ground'), ('MI_Mask', 'GroundMask')):
            self.assertEqual(rules.year_surface('streets__drape_e0_n0_baked_from_above', was)[0], want)
        self.assertNotIn('Ground', rules.year_surface('ground_e0_n0_baked_from_above', 'MI_Blend')[0])
        self.assertNotIn('Ground', rules.year_surface('ground_sill_timber_1', 'MI_Opaque')[0])


class WebRelief(unittest.TestCase):
    """Walls and roofs take their boards, logs and shingles by the web's own rule (web_relief.py)."""

    def test_the_sheets_are_the_webs(self):
        s = web_relief.sheets()
        self.assertEqual(set(s), {'clapboard', 'hewn_log', 'roof_shingle', 'roof_board', 'brick', 'clay'})
        self.assertTrue(all(1 < v['tile_m'] < 10 for v in s.values()))
        self.assertEqual((s['roof_shingle']['tone'], s['roof_board']['tone']), (1.0, 0.0))      # the board roof has no tone in its sheet

    def test_paint_hides_the_wood_and_a_post_stands_up(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / '1835').mkdir()
            for name, r in (('bare', {'archetype': 'frame_dwelling'}), ('white', {'archetype': 'frame_dwelling', 'reconstruction': {'finish_key': 'white_paint'}}),
                            ('fort', {'archetype': 'palisade'}), ('mill', {'archetype': 'windmill'})):
                (Path(d) / f'1835/{name}.json').write_text(json.dumps(r))
            got = web_relief.worn(dict.fromkeys(['bare__x', 'white__x', 'fort__x', 'mill__x', 'none__x']), 1835, data=d)
        self.assertGreater(got['bare__x']['wall']['tone'], got['white__x']['wall']['tone'])
        self.assertTrue(got['fort__x']['log']['upright'])
        self.assertEqual(set(got['mill__x']), {'roof_shingle', 'roof_board'})
        self.assertEqual(set(got['none__x']), {'roof_shingle', 'roof_board'})

    def test_soil_stains_the_foot_of_an_early_wall_and_picket_and_of_no_other(self):
        records = {'first_fort_wharf': {'archetype': 'log_dwelling'}, 'house': {'archetype': 'frame_dwelling'}, 'cabin': {'archetype': 'log_dwelling'},
                   'pale': {'archetype': 'palisade', 'attributes': {'wall_kind': {'value': 'picket_stockade'}}}, 'rails': {'archetype': 'palisade', 'attributes': {'wall_kind': {'value': 'worm_fence'}}}}

        def feet(year):
            with tempfile.TemporaryDirectory() as d:
                (Path(d) / year).mkdir()
                for name, r in records.items():
                    (Path(d) / f'{year}/{name}.json').write_text(json.dumps({**r, 'id': name, 'scene': year}))
                got = web_relief.worn({f'{n}__x': None for n in records}, year, data=d)
            return {n: {k: v['foot'] for k, v in got[f'{n}__x'].items() if 'foot' in v} for n in records}
        early, late = feet('1812'), feet('1904')
        self.assertEqual((early['house'], early['cabin']['log'], early['pale'], early['rails'], early['first_fort_wharf']['log']), ({'wall': 1}, 1, {'log': 2}, {'log': 0}, 0))
        self.assertFalse(any(v for r in late.values() for v in r.values()))

    def test_the_foots_sums_are_the_webs_and_a_changed_one_stops_the_import(self):
        said = web_relief.toned()
        for words in ('if (Up < 0.56)', '0.38 + 0.54 * salt', '0.0 * 0.12 - grain * 0.52', 'float3(0.50, 0.39, 0.30)'):
            self.assertEqual(said.count(words), 1, words)
        text = (web_relief.WEB / 'wall-relief.js').read_text()
        for a, b in (("&& name !== 'deck' &&", '&&'), ('(1.0 - 0.35 * foot)', '(1.0 - vWallWet * foot)'), ("'picket_stockade'", "'pickets'")):
            with tempfile.TemporaryDirectory() as d:
                (Path(d) / 'wall-relief.js').write_text(text.replace(a, b, 1))
                self.assertNotEqual(text, text.replace(a, b, 1))
                with self.assertRaises(ValueError):
                    web_relief.toned(d)

    def test_an_early_chimney_is_brick_or_clay_and_a_later_one_is_left_alone(self):
        def model(path, *surfaces):
            head = json.dumps({'materials': [{'name': n, 'pbrMetallicRoughness': {'baseColorTexture': {}} if own else {}} for n, own in surfaces]}).encode()
            path.write_bytes(b'glTF' + struct.pack('<IIII', 2, 20 + len(head), len(head), 0x4E4F534A) + head)
            return path
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            for year in ('1835', '1904'):
                (d / year).mkdir()
                for name, r in (('cabin', {'archetype': 'log_dwelling'}), ('shop', {'archetype': 'frame_dwelling'})):
                    (d / f'{year}/{name}.json').write_text(json.dumps(r))
            files = {'cabin__x': model(d / 'a.glb', ('chimney', False)), 'shop__x': model(d / 'b.glb', ('chimney', False), ('brick', True))}
            early, late = (web_relief.worn(files, y, data=d) for y in (1835, 1904))
        self.assertEqual((early['cabin__x']['chimney']['sheet'], early['shop__x']['chimney']['sheet']), ('clay', 'brick'))
        self.assertNotIn('brick', early['shop__x'])      # it brings its own picture
        self.assertNotIn('chimney', {**late['cabin__x'], **late['shop__x']})


class ShapesAfterAnImport(unittest.TestCase):
    def run_with(self, answer):
        with tempfile.TemporaryDirectory() as d:
            log, seen, project = Path(d) / 'p.import-1904.log', {}, Path(d) / 'p'
            mesh = project / run_tiles.year_dirs('1904')[0] / 'a.uasset'
            mesh.parent.mkdir(parents=True)
            mesh.write_text('mesh')
            was = sorted(Path(d).rglob('*'))

            def editor(a, at, script, job, log_, draws=False, shapes=False):
                self.assertNotEqual(at, project)
                self.assertEqual('mesh', (at / mesh.relative_to(project)).read_text())
                (at / 'Config/DefaultEngine.ini').write_text('an editor adds to it')
                seen.update(script=script, shapes=shapes, job=json.loads(job.read_text()))
                if answer:
                    Path(seen['job']['result']).write_text(json.dumps(answer))
                return 0 if answer else 3
            with mock.patch.object(run_tiles, 'commandlet', editor):
                got = run_tiles.finish_shapes(None, project, '1904', log)
            self.assertEqual(was, sorted(Path(d).rglob('*')))      # nothing changed, nothing left behind
        return got, seen

    def test_a_whole_run_says_so_and_a_failed_one_does_not_raise(self):
        got, seen = self.run_with({'on': True, 'meshes': 7, 'done': 7, 'seconds': 1.5})
        self.assertTrue(got['finished'] and seen['shapes'] and seen['job']['root'] == '/Game/WebSlice/1904')
        self.assertFalse(self.run_with({'on': True, 'meshes': 7, 'done': 6, 'seconds': 1.5})[0]['finished'])
        self.assertFalse(self.run_with({'on': False, 'meshes': 7, 'done': 7, 'seconds': 1.5})[0]['finished'])
        got, _ = self.run_with(None)
        self.assertFalse(got['finished'])
        self.assertIn('exit 3', got['why'])


class SeeThroughGlass(unittest.TestCase):
    def test_a_pane_is_as_dark_as_the_webs(self):
        dark = (ROOT / 'renderers/web/js/glass.js').read_text().split("mode === 'clear'")[1].split('else {')[1].split('}')[0]
        self.assertIn(f'glass.color.multiplyScalar({rules.PANE_DARK});', dark)


class Photographs(unittest.TestCase):
    """The photographed walls and grounds are the web's own shaders, word by word (web_photos.py)."""
    @classmethod
    def setUpClass(cls):
        cls.r = web_photos.read()

    def test_nothing_of_the_webs_language_is_left(self):
        for ground in (None, False, True):
            code = web_photos.code(self.r, ground)
            for a, b in ('{}', '()', '[]'):
                self.assertEqual(code.count(a), code.count(b))
            self.assertIsNone(re.search(r'\b(vec[234]|mat[234]|fract|mix|mod|varying|uniform|dFdx|dFdy|discard|texture\w*|chi(Held|YardNoise|YardHash))\b|[`$#]', code))

    def test_each_kind_brings_what_the_web_gives_it(self):
        wall, yard, mud = (web_photos.code(self.r, g) for g in (None, False, True))
        self.assertNotIn('chiFray', wall)
        self.assertIn('if (diffuseColor.a < 0.999 && diffuseColor.a < chiFray) Keep = 0.0;', yard)
        self.assertNotIn('chiCoal', yard)
        for part in ('chiCoal', 'chiTie', 'chiRock', 'chiDrift'):
            self.assertIn(part, mud)

    def test_every_photograph_has_its_place_on_the_strip(self):
        b, i, size = web_photos.STRIP.read_bytes(), 2, None      # a JPEG's segments; the frame's own says height and width
        while size is None:
            size = struct.unpack('>HH', b[i + 5:i + 9]) if b[i + 1] in (0xC0, 0xC2) else None
            i += 2 + struct.unpack('>H', b[i + 2:i + 4])[0]
        self.assertEqual(size, (web_photos.TILE * len(self.r['layer']), web_photos.TILE))
        self.assertLessEqual(len(self.r['layer']), web_photos.SLOTS)
        self.assertEqual(bin(web_photos.TILE * web_photos.SLOTS).count('1'), 1)

    def test_a_part_the_web_changed_stops_the_import(self):
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'landmarks.js'
            f.write_text(web_photos.SOURCES[1].read_text().replace('${muddy ? `// T-4630', '${wet ? `// T-4630'))
            with self.assertRaises(ValueError):
                web_photos.read((web_photos.SOURCES[0], f, web_photos.SOURCES[2]))

    def test_only_a_material_whose_export_says_so_wears_them(self):
        said = {'photo': {'scale': 1.6, 'bump': 1, 'soot': 0}}
        self.assertEqual(rules.year_surface('context_grounds_x', 'M_Default_Opaque_DS', said), ('PhotoGround', True))
        self.assertEqual(rules.year_surface('context_landmarks_x', 'M_Default_Opaque', said), ('Photo', False))
        self.assertEqual(rules.year_surface('context_grounds_x', 'M_Default_Opaque', {}), ('Opaque', False))


class HouseFronts(unittest.TestCase):
    """The painted fronts of 1904 and 1933 are the web's own shaders, word by word (web_fronts.py)."""
    def test_nothing_of_the_webs_language_is_left(self):
        for code in (web_fronts.fronts_04(), web_fronts.fronts_33()):
            for a, b in ('{}', '()', '[]'):
                self.assertEqual(code.count(a), code.count(b))
            self.assertIsNone(re.search(r'\b(vec[234]|mat[234]|fract|mix|mod|varying|uniform|dFdx|dFdy|texture2D)\b|[`$]', code))
            self.assertEqual(len(re.findall(r'\bGlass = ', code)), 2)      # none at first, then the panes

    def test_the_webs_own_numbers_come_through(self):
        web = (web_fronts.WEB / 'context.js').read_text()
        for line in ('float storeyWant = kind > 2.5 && kind < 3.5 ? 3.9 : kind > 3.5 ? 99.0 : 3.4;', 'float ww = kind > 2.5 && kind < 3.5 ? 1.05 : kind > 3.5 ? 0.6 : 0.48;'):
            self.assertIn(line, web)
            self.assertIn(line, web_fronts.fronts_04())

    def test_a_line_that_moved_stops_the_import(self):
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'context.js'
            f.write_text((web_fronts.WEB / 'context.js').read_text().replace('diffuseColor.rgb = mix(far, c, crisp);', 'diffuseColor.rgb = c;'))
            with self.assertRaises(ValueError):
                web_fronts.fronts_04(f)

    def test_a_cornice_and_a_roof_of_1933_go_by_their_own_numbers(self):
        said = {'fair_wall33_x': {'numbers': 'TEXCOORD_2 and _3 the seed; on a cornice TEXCOORD_0.y is how far down'}}
        self.assertTrue(rules.capped(said) and rules.numbered(said))
        self.assertFalse(rules.capped({'fair_wall33_x': {'numbers': 'TEXCOORD_2 and _3 the seed'}}))
        for capped in (True, False):
            code = web_fronts.fronts_33(capped=capped)
            self.assertIn(f'bool Capped = {str(capped).lower()};', code)
            self.assertIn('if (down > .001) diffuseColor.rgb = edge*(.84+.23*seam-.36*down);', code)

    def test_which_walls_wear_them(self):
        self.assertEqual(rules.year_surface('context_facade_ffffff', 'M_Default_Opaque')[0], 'Front1904')
        self.assertEqual(rules.year_surface('fair_wall33_03df13f02d80', 'M_Default_Opaque')[0], 'Front1933')
        self.assertEqual(rules.year_surface('context_flat_ffffff', 'M_Default_Opaque')[0], 'Opaque')      # cornices stay plain

    def test_doors_stand_on_the_wall_the_web_puts_them_on(self):
        self.assertIn('vWall = aFacade * (xFace ? 1.0 : -1.0)', (ROOT / 'renderers/web/js/context.js').read_text())
        self.assertIn('wall = g.attributes.aFacade.getX(i) > 0.5 ? (x ? 2 : 1) : 0', (SLICE / 'tile_capture_fairs.js').read_text())
        self.assertIn('float vWall = Wall == 2 ? 1 : Wall == 1 ? -1 : 0;', web_fronts.BEFORE_33)
        self.assertIn('float vWall = Which.y * (xFace ? 1 : -1);', web_fronts.BEFORE_04)

    def test_a_house_of_1933_brings_its_own_number_or_does_not(self):
        two = 'TEXCOORD_0 metres along the wall and up it; TEXCOORD_1 half its length, its height'
        four = two + '; COLOR_0.a * 255: kind; TEXCOORD_2 and _3 its seed and unit'      # as tile_capture_fairs.js words it
        self.assertFalse(rules.numbered({'fair_wall33_1': {'numbers': two}, 'other': {'numbers': four}, 'fair_wall33_2': {}}))
        self.assertTrue(rules.numbered({'fair_wall33_1': {'numbers': four}}))
        said = (SLICE / 'tile_capture_fairs.js').read_text()
        if 'TEXCOORD_2' in said:      # the export that writes them: its own words must be understood
            self.assertTrue(rules.numbered({'fair_wall33_1': {'numbers': next(x for x in said.splitlines() if 'TEXCOORD_2' in x and 'numbers' in x)}}))

    def test_a_changed_front_renews_its_walls_and_the_surfaces_alone(self):
        def units():
            kinds = {n: [rules.year_surface(n, w)[0] for w in ('Opaque', '_Mask')] for n in ('context_facade_ffffff', 'context_flat_ffffff')}
            return {n for n, k in kinds.items() if 'Front1904' in k}
        self.assertEqual(units(), {'context_facade_ffffff'})
        before, real = run_tiles.fronts_rule(), web_fronts.fronts_04
        try:
            web_fronts.fronts_04 = lambda: real() + ' '
            self.assertNotEqual(run_tiles.fronts_rule(), before)
        finally:
            web_fronts.fronts_04 = real


class SouthSide1933(unittest.TestCase):
    """The South Side's walls, steps, yards, weeds and posters are the web's own shaders, word by word (web_south.py)."""
    def test_nothing_of_the_webs_language_is_left(self):
        got = web_south.read()
        self.assertEqual(set(got), set(rules.SOUTH.values()))
        for kind, code in got.items():
            for a, b in ('{}', '()', '[]'):
                self.assertEqual(code.count(a), code.count(b), kind)
            self.assertIsNone(re.search(r'\b(vec[234]|mat[234]|fract|mix|mod|varying|uniform|dFdx|dFdy|texture2D|viewMatrix)\b|[`$]', code), kind)

    def test_a_pane_is_told_from_its_wall(self):
        got = web_south.read()
        for kind, line in (('Hall1933', 'Pane = glass * (1. - drawn);'), ('Hospital1933', 'Pane = hospGlass;'), ('Church1933', 'Pane = chRough;')):
            self.assertIn(line, got[kind])

    def test_a_line_that_moved_stops_the_import(self):
        with tempfile.TemporaryDirectory() as d:
            for name, old in (('HALLS', 'float glass = seen * (1. - bar);'), ('FABRIC', 'function tufts('), ('CHURCHES', '(viewMatrix*vec4(0.,1.,0.,0.)).xyz')):
                real, f = getattr(web_south, name), Path(d) / name
                self.assertEqual(real.read_text().count(old), 1, name)
                f.write_text(real.read_text().replace(old, 'somethingElse('))
                try:
                    setattr(web_south, name, f)
                    with self.assertRaises(ValueError):
                        web_south.read()
                finally:
                    setattr(web_south, name, real)

    def test_which_materials_wear_them(self):
        self.assertEqual(rules.year_surface('fair_hall33_03df13f02d80', 'M_Default_Opaque')[0], 'Hall1933')
        self.assertEqual(rules.year_surface('fair_steps33_surface33_ab12_03df13f02d80', 'M_Default_Opaque')[0], 'Steps1933')
        self.assertEqual(rules.year_surface('fair_plain_03df13f02d80', 'M_Default_Opaque')[0], 'Opaque')

    def test_a_surface_the_export_promises_and_the_import_does_not_make(self):
        kept = {'materials': {'fair_hall33_1': {}}, 'web_shaders': {'claims': {'fair_hall33_1': 'Hall1933'}}}
        self.assertEqual(rules.broken_promises(kept), [])
        lost = {'materials': {'fair_plain_1': {}}, 'web_shaders': {'claims': {'fair_plain_1': 'Hall1933'}}}
        self.assertEqual(len(rules.broken_promises(lost)), 1)
        self.assertEqual(rules.broken_promises({'materials': {}}), [])      # an export from before


class Fair1893(unittest.TestCase):
    """The 1893 fair's photographs, coats and brick edging are the web's own shaders, word by word (web_fair93.py)."""
    def test_nothing_of_the_webs_language_is_left(self):
        r = web_fair93.read()
        for kind in web_fair93.KINDS:
            code = web_fair93.code(r, kind)
            for a, b in ('{}', '()', '[]'):
                self.assertEqual(code.count(a), code.count(b), kind)
            self.assertIsNone(re.search(r'\b(vec[234]|mat[234]|fract|mix|mod|varying|uniform|dFdx|dFdy|texture2D|textureGrad|viewMatrix|instanceMatrix|aFair\w+|FAIR_(HALL|ADMIN|STONE|RIDE|SHOPS|FURNITURE))\b|[`$#]', code), kind)

    def test_a_pixel_comes_out_as_on_the_web(self):
        """Both shaders run, on pieces the web's own code finished and the export wrote: colour, lie, roughness and metal of a pixel."""
        pixels, cases, metal = shader_fair93.Pixels(), shader_fair93.cases(), set()
        cases.pop('round')
        for name, case in cases.items():
            for w in ((0.313, 0.427, 0.26), (0.553, 0.157, 0.29), (0.117, 0.241, 0.642)):
                web, here = pixels.both(case, w, 0.3 if 'sash' in name else 1.0)
                self.assertLess(shader_run.unlike(web, here), 0.001, f'{name}: {web} on the web, {here} here')
                metal.add(here[3] > 0.2)
        self.assertEqual(metal, {True, False})      # the gilt of the halls is among them
        self.assertEqual({c['coat'] for c in cases.values()}, {None, *(f'FAIR_{k.upper()}' for k in web_fair93.COATS)})

    def test_glass_stays_glass_all_over_a_pane(self):
        """T-4675: a crystal's kind and corner came in one number, and between corners that number named wood and gilt."""
        pixels, cases = shader_fair93.Pixels(), shader_fair93.cases()
        for name in ('hall: a crystal strip', 'hall: its second half', 'hall: a long crystal strip'):
            for i in range(1, 9):
                for k in range(1, 9 - i):
                    web, here = pixels.both(cases[name], ((i + 0.13) / 9.4, (k + 0.07) / 9.4, 1 - (i + k + 0.2) / 9.4))      # clear of the joints, where a rounding decides
                    self.assertEqual(here[3], 0.0, name)
                    self.assertLess(here[2], 0.3, name)      # smooth as glass: wood has 0.69, gilt 0.46
                    self.assertLess(shader_run.unlike(web, here), 0.001, name)
        with self.assertRaises(ValueError):      # an export with the packed number
            web_fair93.numbers_of('fair_coat_hall_0123', {'corners': 'uv1 [aFairObject, aFairCloth.w * 255]'})

    def test_a_round_piece_is_lit_round(self):
        corner = shader_fair93.cases()['round']['corners'][0]      # its own normal is (0, 0, 1), its round one (.6, 0, .8), and it stands a quarter turn round
        for got, want in zip(corner['tile']['N'], (0.8, 0, -0.6)):
            self.assertAlmostEqual(got, want, 5)

    def test_a_hall_wears_both_and_its_coat_lies_on_top(self):
        code = web_fair93.code(web_fair93.read(), 'Hall1893')
        photo, coat = code.index('float2 fairUv'), code.index('cast(Cast, CastSampler,', code.index('float3 seen('))
        self.assertLess(photo, coat)
        self.assertNotIn('strip(Strip', web_fair93.code(web_fair93.read(), 'Stone1893'))

    def test_a_line_that_moved_stops_the_import(self):
        moved = ((web_fair93.PHOTO, 'const float '), (web_fair93.PHOTO, 'const colour = /* glsl */`'), (web_fair93.COAT, 'const bump=/* glsl */`'),
                 (web_fair93.COAT, 'p.xz-=vec2(4500.,11500.);'), (web_fair93.COAT, 'if(uv.y>900.)'), (web_fair93.OPENINGS, 'ROOM_FAMILIES = '))
        with tempfile.TemporaryDirectory() as d:
            for real, old in moved:
                f = Path(d) / real.name
                self.assertIn(old, real.read_text(), real.name)
                f.write_text(real.read_text().replace(old, 'somethingElse '))
                with self.assertRaises(ValueError, msg=old):
                    r = web_fair93.read([f if x == real else x for x in (web_fair93.PHOTO, web_fair93.COAT, web_fair93.OPENINGS)])
                    for kind in web_fair93.KINDS:
                        web_fair93.code(r, kind)

    def test_the_bricks_of_the_edging(self):
        bond, code = web_fair93.edging()
        self.assertEqual([round(v, 4) for v in bond['edging']], [0.2222, 0.1111, 0.5, 0.42])
        at = [float(v) for v in re.search(r'EN\.y \+ ([\d.]+), .* \+ ([\d.]+)\);', code).groups()]
        a, e, n = -math.pi / 180, 4500.0, -11500.0      # where the web's own coordinate is at the place the metres are counted from, whole pictures of eight metres aside
        self.assertAlmostEqual((math.cos(a) * e - math.sin(a) * n) / 8 % 1, at[0], 4)
        self.assertAlmostEqual((math.sin(a) * e + math.cos(a) * n) / 8 % 2, at[1], 4)
        with tempfile.TemporaryDirectory() as d:
            for old in ('vec2 joint=.0045/fairBond.xy;', "(year === '1893' ? -1 : 2)", 'edging:[8/36,8/72,.5,.42]'):
                f = Path(d) / 'fair-walks.js'
                self.assertEqual(web_fair93.WALKS.read_text().count(old), 1, old)
                f.write_text(web_fair93.WALKS.read_text().replace(old, 'fairNew();'))
                with self.assertRaises(ValueError, msg=old):
                    web_fair93.edging(f)

    def test_the_coats_picture_is_the_webs(self):
        with tempfile.TemporaryDirectory() as d:
            a, b = (Path(web_fair93.cast(Path(d) / f'{k}.png')).read_bytes() for k in 'ab')
            self.assertEqual(a, b)
            self.assertEqual(struct.unpack('>II', a[16:24]), (256, 256))
            f = Path(d) / 'moved.js'
            f.write_text(web_fair93.COAT.read_text().replace('function surfaceTile() {', 'function otherTile() {'))
            with self.assertRaises(ValueError):
                web_fair93.cast(Path(d) / 'c.png', f)

    def test_which_materials_wear_them_and_what_they_are_told(self):
        for name, kind in (('fair_photo_6a3ce747440e', 'Photo1893'), ('fair_coat_photo_hall_0123', 'Hall1893'), ('fair_coat_hall_0123', 'Hall1893'), ('fair_coat_admin_56b2_0123', 'Admin1893'),
                           ('fair_coat_furniture_many_0123', 'Furniture1893'), ('fair_plain_0123', 'Opaque'), ('fair_front_0123', 'Opaque')):
            self.assertEqual(rules.year_surface(name, 'M_Default_Opaque')[0], kind)
        turned = [0.6, 0, -0.8, 0, 0, 1, 0, 0, 0.8, 0, 0.6, 0, 10, 2, 30, 1]
        said = web_fair93.numbers_of('fair_coat_admin_56b2_0123', {'corners': 'x', 'frame': turned})
        self.assertEqual((said['scalars']['Placed'], said['vectors']['Origin'], said['vectors']['Turn0']), (1.0, (1000, 3000, 200), (0.6, 0, -0.8)))
        self.assertEqual(web_fair93.numbers_of('fair_coat_hall_0123', {'corners': 'x, how far across it, how far along it', 'atlas': [768, 512]})['vectors']['Atlas'], (768, 512, 0))
        self.assertEqual(web_fair93.numbers_of('fair_coat_furniture_many_0123', {'corners': 'x', 'frame': 'many'})['scalars'], {'Placed': 2.0})
        for name, record in (('fair_photo_0123', {}), ('fair_coat_stone_0123', {'face': 'x'}), ('fair_coat_admin_0123', {'corners': 'x', 'frame': [2 * v for v in turned]})):
            with self.assertRaises(ValueError):      # an export from before, or a frame that stretches
                web_fair93.numbers_of(name, record)


class Basins1893(unittest.TestCase):
    """The waters of the 1893 fair are the web's water with the web's own additions (web_basin.py)."""
    BOX = {'box': [0.0, 0.0, 0.01, 0.01]}

    def test_nothing_of_the_webs_language_is_left(self):
        code = web_water.code(web_water.read(False, basin={**web_basin.read(), **self.BOX}))
        for a, b in ('{}', '()', '[]'):
            self.assertEqual(code.count(a), code.count(b))
        self.assertIsNone(re.search(r'\b(vec[234]|fract|mix|mod|texture2D|viewMatrix|uniform)\b|[`$#]', code))
        for part in ('max(0.3, ', 'palFine * palChop', 'Bed.SampleLevel(BedSampler, shoalUv, 0)', 'Metal = '):
            self.assertIn(part, code)
        self.assertNotIn('Metal', web_water.code(web_water.read(False)))

    def test_the_water_mirrors_what_the_webs_bent_ray_meets(self):
        water, furthest = shader_basin.Water(), 0
        for i in range(36):
            high, turn = (0.16, 0.3, 0.6, 0.95)[i % 4], i * 1.1
            flat = math.sqrt(1 - high * high)
            v = shader_run.V((flat * math.cos(turn), high, flat * math.sin(turn)))
            (ray, _), (_, lie, _, _) = water.both((4800 + 7.3 * i, 0.19, 11900 + 3.1 * i), v, (15.0, 60.0, 150.0)[i % 3], (0.1 * math.sin(i), 0.1 * math.cos(i)), 1.7 * i)
            sees = shader_run.WORKS['reflect'](shader_run.V(-x for x in v.v), lie)
            still = shader_run.V((-v.v[0], v.v[1], -v.v[2]))
            self.assertLess(math.dist(ray.v, sees.v), 0.004 + 0.25 * math.dist(ray.v, still.v), (i, high))
            furthest = max(furthest, math.dist(ray.v, still.v))
        self.assertGreater(furthest, 0.05)

    def test_the_small_ripple_is_the_webs_tenth_and_ends_far_out(self):
        """T-4675: whole, it threw the image of a hall up into the clouds."""
        water, lies = shader_basin.Water(), lambda fine, far: water.both((4850, 0.19, 11920), (0.9, 0.3, 0.2), far, fine)[1][1]
        near, out = (math.dist(lies((0.1, 0), far).v, lies((0, 0), far).v) for far in (10.0, 150.0))
        self.assertAlmostEqual(near, 0.01, 3)
        self.assertEqual(out, 0)

    def test_the_metal_gives_back_the_webs_share(self):
        """A colour at a time the light sent back and the mirror add up to the web's. Each alone leans: one number of metal serves three colours."""
        water, v = shader_basin.Water(), (0.2, 0.95, 0.1)
        for deep, body in ((1.0, shader_basin.BODY), (0.1, shader_basin.BODY), (1.0, (0.02, 0.09, 0.05))):
            _, (colour, lie, metal, specular) = water.both((4850, 0.19, 11920), v, deep=deep, body=body)
            self.assertEqual(specular, 0)
            back, mirror = shader_basin.parts(colour, metal, specular)
            share = sum(mirror) / 3      # exact as a mean
            own = [c - share for c in colour]
            self.assertAlmostEqual(sum(back) / 3, sum(own) / 3, 5)
            for b, m, o in zip(back, mirror, own):
                self.assertAlmostEqual(b + m, o + share, 6)
                self.assertAlmostEqual(b - o, (sum(own) / 3 - o) * metal, 5)      # so much of the water's hue moves over into the mirror
            if deep == 1:
                self.assertAlmostEqual(share, 0.3 + 0.04 * 0.7, 2)      # the sky kept from above, and what any water mirrors

    def test_a_line_that_moved_stops_the_import(self):
        with tempfile.TemporaryDirectory() as d:
            for old in ('SKY_FROM_ABOVE = 0.3', 'float palCalm = ', 'texture2D(uShoalBed, shoalUv)', 'vec3(0.30, 0.285, 0.20) *', 'mirror + hook + shoal + wake', 'chiF = max(chiF, uPalFloor);'):
                f = Path(d) / 'fair-water-1893.js'
                self.assertEqual(web_basin.WATER.read_text().count(old), 1, old)
                f.write_text(web_basin.WATER.read_text().replace(old, 'somethingElse'))
                with self.assertRaises(ValueError, msg=old):
                    web_basin.read(f)

    def test_the_basins_get_mirrored_rays_and_the_glass_of_the_halls_none(self):
        """T-4675: a door of glass filling the screen cost two milliseconds of rays nobody saw."""
        until, pixels, water = rules.MIRRORS_UNTIL['1893'], shader_fair93.Pixels(), web_water.code(web_water.read(False, basin={**web_basin.read(), **self.BOX}))
        _, (_, _, glass, _) = pixels.both(shader_fair93.cases()['hall: a crystal strip'])
        keen = float(re.search(r'keen = min\(Rough, ([\d.]+)\)', water).group(1))
        self.assertLess(keen, until - 0.1)      # the engine lets the rays fade over the last tenth
        self.assertGreater(glass, until)
        self.assertEqual(set(rules.MIRRORS_UNTIL), {'1893'})

    def test_the_bed_is_the_webs_and_lies_over_the_fair(self):
        with tempfile.TemporaryDirectory() as d:
            got = web_basin.depth(Path(d) / 'bed.png')
            w, h = struct.unpack('>II', Path(got['file']).read_bytes()[16:24])
        x, z, kx, kz = got['box']
        self.assertTrue(x < 4716 < x + 1 / kx and z < 12043 < z + 1 / kz)      # the Administration Building
        self.assertTrue(500 < w <= 1024 and 500 < h <= 1024)


class TownTurf(unittest.TestCase):
    def test_only_1835_has_a_town_of_short_turf(self):
        with tempfile.TemporaryDirectory() as d:
            t = ground_grain.turf(Path(d), 1835)
            self.assertIsNone(ground_grain.turf(Path(d), 1904))
            self.assertTrue(Path(t['file']).is_file() and Path(t['mask']['file']).is_file())
        self.assertTrue(0.2 < t['mean'] < 0.6 and all(a < b for a, b in zip(t['dark'], t['light'])))
        self.assertTrue(ground_grain.turf_files(1835))
        self.assertEqual(ground_grain.turf_files(1904), [])


class YearApp(unittest.TestCase):
    """build_year_app.py takes a year only as the importer left it."""
    def test_a_changed_missing_or_partial_year_is_refused(self):
        import build_year_app as app
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            self.assertIn('never imported', app.year_problems(root, '1835')[1][0])
            (root / 'ChicagoTiles').mkdir()
            (root / 'a.uasset').write_bytes(b'a')
            (root / 'map.umap').write_bytes(b'm')
            files = {n: app.sha256(root / n) for n in ('a.uasset', 'map.umap')}
            ledger = {'level_files': {'map.umap': files['map.umap']}, 'units': {'tiles/outer': {'files': {'a.uasset': files['a.uasset']}}}}
            (root / 'ChicagoTiles/1835.json').write_text(json.dumps(ledger))
            self.assertEqual(app.year_problems(root, '1835')[1], [])
            (root / 'a.uasset').write_bytes(b'b')
            self.assertIn('a.uasset', app.year_problems(root, '1835')[1][0])
            ledger['units'] = {'tiles/e0_n0': {'files': {}}}
            (root / 'ChicagoTiles/1835.json').write_text(json.dumps(ledger))
            self.assertIn('in part only', app.year_problems(root, '1835')[1][0])


class WaterTest(unittest.TestCase):
    """The river and the lake take their colour, waves and share of sky from the web's own files (web_water.py)."""

    def test_the_river_is_1871s_alone(self):
        r = web_water.read(True)
        self.assertEqual((len(r['each']), r['mirror'], r['wind']), (6, [4.0, 0.7], 225.0))
        code, lake = web_water.code(r), web_water.code(web_water.read(False))
        for word in ('vec2(', 'mix(', 'fract(', '${', 'fwidth'):
            self.assertNotIn(word, code)
        self.assertIn('chiRivPlume', code)
        self.assertNotIn('chiRiv', lake)
        self.assertEqual(code.count('{'), code.count('}'))

    def test_a_river_written_otherwise_stops_the_import(self):
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'river.js'
            f.write_text(web_water.RIVER.read_text().replace('chiRivSky *= mix(0.1, 0.62, uRivDay)', 'chiRivSky *= uRivDay'))
            with self.assertRaises(ValueError):
                web_water.read(True, (web_water.LAKE, f, web_water.WIND))


class LeavesTest(unittest.TestCase):
    """A grown tree's far tufts and near blades are unpacked by the web's own shader text (web_leaves.py)."""

    def test_the_texts_are_hlsl(self):
        r = web_leaves.read()
        for text in r.values():
            for word in (' vec2(', 'mix(', 'fract(', 'discard', 'gl_', 'fwidth', '#', '${', '`'):
                self.assertNotIn(word, text)
            self.assertEqual((text.count('{'), text.count('(')), (text.count('}'), text.count(')')))
        self.assertIn('uv.x > 1.5', r['seat'])
        self.assertIn('nick', r['leaf'])
        self.assertIn('family', r['leaf'])

    def test_a_crown_gets_the_webs_share_of_the_sky(self):
        through = sum(w * c for w, c in zip((0.2126, 0.7152, 0.0722), rules.LEAF_THROUGH))
        self.assertAlmostEqual(web_leaves.sky_share(through), 0.6, 2)
        whole = web_leaves.DAY.read_text()
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'time-of-day.js'
            f.write_text(whole.replace('const LEAF_SKY_DAY = 0.22;', 'const LEAF_SKY_DAY = 0.11;'))
            self.assertAlmostEqual(web_leaves.sky_share(through, f), 0.3, 2)
            f.write_text(whole.replace('const LEAF_SKY_DAY', 'const LEAF_SKY_NOON'))
            with self.assertRaises(ValueError):
                web_leaves.sky_share(through, f)

    def test_leaves_written_otherwise_stop_the_import(self):
        whole = web_leaves.SOURCE.read_text()
        for line in ('chiCutTuft = true;', 'if (uv.x > 1.5) {', 'if (vMapUv.x < -.5) {', 'fwidth(t)'):
            with self.subTest(line), tempfile.TemporaryDirectory() as d:
                f = Path(d) / 'leaf-soft.js'
                self.assertIn(line, whole)
                f.write_text(whole.replace(line, 'x'))
                with self.assertRaises(ValueError):
                    web_leaves.read(f)


if __name__ == '__main__':
    unittest.main()
