#!/usr/bin/env python3
"""The Unreal web slice's rules that need no engine: surfaces, light, Nanite, doubled street strips, pairs."""
import ast
import json
import math
import random
import re
import runpy
import shutil
import sys
import struct
import subprocess
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
SLICE = ROOT / 'renderers/unreal/web_slice'
sys.path.insert(0, str(SLICE))
sys.path.insert(0, str(ROOT / 'tools'))
import ground_grain  # noqa: E402
import run_tiles  # noqa: E402
import shader_basin  # noqa: E402
import shader_fair93  # noqa: E402
import shader_run_1871  # noqa: E402
import shader_run_1893  # noqa: E402
import sky_picture  # noqa: E402
import slice_rules as rules  # noqa: E402
import tiles_bundle  # noqa: E402
import web_basin  # noqa: E402
import web_fair93  # noqa: E402
import web_fronts  # noqa: E402
import web_lagoon  # noqa: E402
import web_patches  # noqa: E402
import web_photos  # noqa: E402
import web_paving  # noqa: E402
import web_south  # noqa: E402
import web_fair33  # noqa: E402
import web_leaves  # noqa: E402
import web_levels  # noqa: E402
import web_light  # noqa: E402
import web_water  # noqa: E402
import web_relief  # noqa: E402
import web_sky  # noqa: E402
import shader_run_1933 as sums  # noqa: E402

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


class WebSky(unittest.TestCase):
    """The web's own sky on the dome (web_sky.js, web_sky.py): its file, which way it lies, its colours and its light. Each case has a break that it has to see."""
    SIZE, SUN, CLOUD = (4096, 1280), (247.0, 43.0), (67.0, 20.0)      # bearing and height in degrees

    @staticmethod
    def way(bearing, high):
        a, h = math.radians(bearing), math.radians(high)
        return web_sky.np.array([math.sin(a) * math.cos(h), -math.cos(a) * math.cos(h), math.sin(h)])      # east, south, up

    @classmethod
    def setUpClass(cls):
        np = web_sky.np
        def light(d):
            near = lambda spot, wide: np.exp((d @ cls.way(*spot) - 1) / (1 - math.cos(math.radians(wide))))[..., None]
            blue = np.array([0.02, 0.06, 0.15]) * (1 + 2 * (1 - np.clip(d[..., 2:], 0, 1))) * (1 + 0.3 * d[..., :1] + 0.2 * d[..., 1:2])
            return blue + near(cls.SUN, 9) * [1.7, 3.2, 4.9] + near(cls.CLOUD, 6) * [0.5, 0.5, 0.5]
        with np.errstate(all='ignore'):
            up, round_ = web_sky.ways(cls.SIZE, web_sky.layout())
            d = np.stack([np.cos(up)[:, None] * np.sin(round_), -np.cos(up)[:, None] * np.cos(round_), np.repeat(np.sin(up)[:, None], len(round_), 1)], -1)
            cls.picture = light(d).astype(np.float16)
            marks = [cls.way(i * 15, (8, 16, 28)[i % 3]) for i in range(24)]
            cls.sky = {'size': list(cls.SIZE), 'marks': [{'toward': [m[0], m[2], m[1]], 'light': light(m[None])[0].tolist()} for m in marks],
                       'shown': {'curve': 'NeutralToneMapping', 'exposure': 0.95, 'veil': 0, 'veil_tint': [1, 1, 1], 'band': 0, 'haze': [0, 0, 0]}}
        cls.table = web_sky.film_back(17)

    def wrong(self, picture, **sky):
        return '; '.join(web_sky.check(picture, {**self.sky, **sky}, web_sky.layout()))

    def test_north_is_north(self):
        np, p = web_sky.np, self.picture
        self.assertEqual(self.wrong(p), '')
        for name, turned in (('mirrored', p[:, ::-1]), ('turned by two degrees', np.roll(p, self.SIZE[0] // 180, 1)), ('south for north', np.roll(p, self.SIZE[0] // 2, 1)), ('upside down', p[::-1])):
            self.assertIn('another way round', self.wrong(turned), name)

    def test_the_sun_and_the_cloud_stand_where_they_stood(self):
        """In the picture, on the dome, and in the sky light's cube."""
        np = web_sky.np
        f = self.picture.astype(np.float32)
        faces, _ = web_sky.face_ways(64)
        cube = web_sky.seen(self.picture, faces, web_sky.layout())
        text = (SLICE / 'tile_sky.py').read_text()
        u, v = re.search(r'float2 uv = float2\((atan2.*? \+ 0\.5), (1 - sqrt.*)\);', text).groups()
        spell = lambda t: t.replace("({f(sky['lowest'])})", 'lowest').replace('d.x', 'x').replace('d.y', 'y').replace('d.z', 'z')
        for spot, ink in ((self.SUN, f[..., 2]), (self.CLOUD, f[..., 0])):
            e, s, h = self.way(*spot)
            at = {'x': e, 'y': s, 'z': h, 'lowest': web_sky.layout(), 'atan2': math.atan2, 'asin': math.asin, 'sqrt': math.sqrt, 'clamp': lambda a, b, c: min(max(a, b), c), 'saturate': lambda a: min(max(a, 0), 1)}
            x, y = eval(spell(u), at), eval(spell(v), at)
            part = np.where(np.abs(np.arange(self.SIZE[0]) / self.SIZE[0] - spot[0] / 360 - 0.5 + (spot[0] > 180)) < 0.1, ink, 0)
            row, column = np.unravel_index(part.argmax(), part.shape)
            self.assertLess(abs(column / self.SIZE[0] - x) * 360, 1.5, spot)
            self.assertLess(abs(row / self.SIZE[1] - y), 0.02, spot)
            k = 2 if spot == self.SUN else 0
            near = (faces / np.linalg.norm(faces, axis=-1, keepdims=True)) @ self.way(*spot)
            self.assertGreater(near.ravel()[np.where(near > 0.8, cube[..., k], 0).argmax()], math.cos(math.radians(3)), spot)
            self.assertLess(eval(spell(u), {**at, 'x': -e}) - x if spot == self.CLOUD else x - eval(spell(u), {**at, 'x': -e}), -0.1, 'east for west is seen')

    def test_a_picture_that_is_none(self):
        np, p = web_sky.np, self.picture
        self.assertIn('it is 2048 by 640', self.wrong(p[::2, ::2], size=[2048, 640]))      # no finer than the web's own
        for bad in (np.nan, -1.0, np.inf):
            q = p.copy()
            q[700, 9, 1] = bad
            self.assertIn('light that is none', self.wrong(q), bad)
        self.assertIn('in the middle', self.wrong(p * np.float16(0)))

    def test_the_page_and_the_import_pack_it_alike(self):
        np = web_sky.np
        half = self.picture[::160, ::512].copy()
        h, w = half.shape[:2]
        js = (SLICE / 'web_sky.js').read_text()
        js = js[js.index('export function spread('):] + f"""
import fs from 'node:fs';
const px = new Uint16Array({half.view(np.uint16).ravel().tolist()});
fs.writeFileSync(process.argv[2], await packed(px, [{w}, {h}]));
const back = await unpacked(fs.readFileSync(process.argv[2])); if (back.length !== px.length * 2) process.exit(2);"""
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / 'pack.mjs').write_text(js)
            subprocess.run(['node', str(Path(d) / 'pack.mjs'), str(Path(d) / 'web.gz')], check=True)
            self.assertTrue((web_sky.read(Path(d) / 'web.gz', [w, h]) == half).all())
            self.assertFalse((web_sky.read(Path(d) / 'web.gz', [w // 2, h * 2]) == half.reshape(h * 2, w // 2, 3)).all())      # read by other rows
            with self.assertRaisesRegex(ValueError, 'are no'):
                web_sky.read(Path(d) / 'web.gz', [w, h + 1])

    def dome_shows(self, here, edit=lambda s: s):
        """tile_sky.py's own web_look in a pretended engine, and its text run for one point of the dome: the light it sends."""
        tree = ast.parse((SLICE / 'tile_sky.py').read_text())
        made = []
        def create(look, kind, x, y):
            made.append(Thing(str(kind), into={}))
            return made[-1]
        at = {'unreal': mock.MagicMock(), 'tools': mock.MagicMock(), 'HOME': '', 'mel': types.SimpleNamespace(create_material_expression=create, connect_material_expressions=lambda *a: True, connect_material_property=lambda *a: True, recompile_material=lambda m: None)}
        exec(compile(ast.Module([n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'web_look'], []), 'tile_sky.py', 'exec'), at)
        sun = self.way(*self.SUN)
        at['web_look'](None, {'lowest': web_sky.layout(), 'ev100': 15.0, 'sun': {'toward': sun.tolist(), 'from_cos': 0.99995, 'over': 0.00002, 'light': [9.0, 8.0, 7.0]}})
        code = edit(next(e.props['code'] for e in made if 'code' in e.props))
        code = re.sub(r'Texture2DSampleGrad\([^)]*\)\.rgb', 'Back', code)
        have = {'Here': tuple(float(v) * 60000 for v in here), 'Eye': (0.0, 0.0, 0.0), 'Back': (0.1, 0.2, 0.3)}
        return shader_run_1871.Shader(shader_run_1871.bare(code), 'hlsl', {k: 3 for k in have}, None).run([dict(have)] * 3, ())[1]

    def test_the_sun_is_a_disc_and_the_dome_sends_light(self):
        """Inside the disc the sun's own light, outside it the picture, and both times 2 ** ev100: the picture holds exposed light."""
        bearing, high = self.SUN
        def both(edit=lambda s: s):
            return [[round(v / 2 ** 15, 4) for v in self.dome_shows(self.way(bearing, h), edit)] for h in (high, high - 0.3, high - 1.5, 5)]
        want = [[9, 8, 7], [9, 8, 7], [0.1, 0.2, 0.3], [0.1, 0.2, 0.3]]
        self.assertEqual(both(), want)
        for old, new in (('1 - smoothstep(', 'smoothstep('), ('return lit * 32768', 'return lit * 1')):
            self.assertNotEqual(both(lambda s, a=old, b=new: s.replace(a, b)), want, old)

    def test_the_cubes_faces_are_the_graphics_cards(self):
        """Which face and which point of it a way falls on, by Direct3D's own table, and that face_ways says the same the other way round. No helper of web_sky's has a part in it."""
        np = web_sky.np
        faces, _ = web_sky.face_ways(64)
        for spot in (self.SUN, self.CLOUD, (90, 5), (270, 5), (5, 3), (185, 8), (300, 80), (80, -70)):
            x, y, z = self.way(*spot)
            # the face, what runs to its right and what runs down it
            face, right, down, most = max(((0, -z, -y, x), (1, z, -y, -x), (2, x, z, y), (3, x, -z, -y), (4, x, -y, z), (5, -x, -y, -z)), key=lambda f: f[3])
            column, row = (int((v / most + 1) / 2 * 64) for v in (right, down))
            there = faces[face, row, column]
            self.assertGreater(there @ self.way(*spot) / np.linalg.norm(there), math.cos(math.radians(1.5)), spot)

    def test_the_screen_shows_the_webs_colour(self):
        np = web_sky.np
        want = np.array([[23, 69, 104], [39, 77, 106], [150, 150, 155], [205, 210, 218], [120, 170, 220]], np.float32) / 255
        light = web_sky.sent(want, self.table, 15.4, web_sky.scales())
        self.assertLess(np.abs(web_sky.screen(light, 15.4, web_sky.scales()) - want).max(), 2.5 / 255)
        self.assertGreater(np.abs(web_sky.screen(want / web_sky.exposed(15.4), 15.4, web_sky.scales()) - want).max(), 20 / 255)      # the web's numbers sent as they are
        self.assertLess(np.abs(web_sky.film(np.array([[0.18] * 3])) - 0.18).max(), 0.001)

    def test_the_webs_numbers_are_read(self):
        text, curves = web_sky.THREE.read_text(), web_sky.curves()
        self.assertEqual(curves['NeutralToneMapping']['foot'], (0.08, 6.25, 0.04))
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'three.js'
            f.write_text(text.replace('StartCompression = 0.8 - 0.04', 'StartCompression = 0.9 - 0.04'))
            self.assertAlmostEqual(web_sky.curves(f)['NeutralToneMapping']['bend'], curves['NeutralToneMapping']['bend'] + 0.1)
            f.write_text(text.replace('color *= newPeak / peak', 'color *= newPeak'))
            with self.assertRaisesRegex(ValueError, 'neutral curve'):
                web_sky.curves(f)
            f.write_text(web_sky.WORLD.read_text().replace('1.0 - smoothstep( 0.0, uHazeBand', '1.0 - smoothstep( 0.1, uHazeBand'))
            with self.assertRaisesRegex(ValueError, 'band at the horizon'):
                web_sky.veil(f)

    def test_the_smoke_of_1871_lies_over_it(self):
        np = web_sky.np
        smoke = {**self.sky, 'shown': {**self.sky['shown'], 'veil': 0.6, 'band': 0.1, 'haze': [0.5, 0.45, 0.4]}}
        show = lambda sky, high: web_sky.shown(np.array([0.02, 0.06, 0.15], np.float32), high, sky, web_sky.curves(), web_sky.veil())
        self.assertLess(np.abs(show(smoke, 0.0) - [0.5, 0.45, 0.4]).max(), 0.13)
        self.assertGreater(np.abs(show(self.sky, 0.0) - [0.5, 0.45, 0.4]).max(), 0.3)
        smoke['shown']['haze'] = [[0.1, 0.1, 0.1]] * 18 + [[0.7, 0.7, 0.7]] * 18      # it has the colour of the horizon the visitor faces: dark in the east, light in the west
        east, west = (web_sky.shown(np.zeros(3, np.float32), 0.0, smoke, web_sky.curves(), web_sky.veil(), math.radians(b)).mean() for b in (90, 270))
        self.assertTrue(east < 0.2 < 0.6 < west, (east, west))

    def test_the_years_light_is_kept(self):
        np = web_sky.np
        d, share = web_sky.face_ways(32)
        web, old = web_sky.seen(self.picture, d, web_sky.layout()) * 40000, np.maximum(d[..., 2:], 0) * [3000.0, 4000.0, 6000.0] + 900
        lit, said = web_sky.kept_light(web, old, d, share, 30000)
        broad = lambda p: np.einsum('fuv,fuvi,fuvc->ic', share * (d[..., 2] > 0), web_sky.broad(d), p)
        self.assertLess(np.abs(broad(lit) - broad(old)).max() / broad(old)[0].min(), 0.02, said)
        self.assertGreater(np.abs(broad(web) - broad(old)).max() / broad(old)[0].min(), 0.3)      # the web's own light would light the year otherwise
        self.assertTrue((lit[d[..., 2] <= 0] == old[d[..., 2] <= 0]).all())
        # What the grass, the cards and a crown ask of it (SkyLightEnvMapSample straight up at full roughness): every way's light by how high it stands.
        asked = lambda p: np.einsum('fuv,fuvc->c', share * np.maximum(d[..., 2] / np.linalg.norm(d, axis=-1), 0), p)
        self.assertLess(np.abs(asked(lit) / asked(old) - 1).max(), 0.01)
        self.assertGreater(np.abs(asked(web) / asked(old) - 1).max(), 0.3)
        there = (d / np.linalg.norm(d, axis=-1, keepdims=True)) @ self.way(*self.CLOUD)
        cloud, beside = (lit[(there > math.cos(math.radians(a))) & (there <= math.cos(math.radians(b)))].mean(0) for a, b in ((3, 0), (25, 20)))
        self.assertGreater(cloud[0], 2 * beside[0])      # the web's cloud stands in the mirror, and is no colour of its own
        self.assertLess(cloud.max() / cloud.min(), 2)
        self.assertGreater(lit[d[..., 2] > 0].min(), 100)      # and nothing round it is black

    def test_the_engines_python_has_no_numpy(self):
        """measure_year.py loads run_tiles.py inside the engine."""
        said = lambda what: subprocess.run([sys.executable, '-c', f"import sys; sys.modules['numpy'] = None; sys.path.insert(0, {str(SLICE)!r}); import {what}"], capture_output=True, text=True)
        self.assertEqual(said('run_tiles, measure_year').stderr, '')
        self.assertIn('numpy', said('web_sky').stderr)

    def test_the_engine_gets_the_picture_it_can_read(self):
        np = web_sky.np
        with tempfile.TemporaryDirectory() as d:
            web_sky.dds(Path(d) / 'a.dds', self.picture[:8, :16])
            web_sky.dds(Path(d) / 'b.dds', np.zeros((6, 4, 4, 3)), cube=True)
            a, b = (Path(d) / 'a.dds').read_bytes(), (Path(d) / 'b.dds').read_bytes()
        self.assertEqual((a[:4], struct.unpack_from('<2I', a, 12), struct.unpack_from('<I', a, 84)[0], len(a)), (b'DDS ', (8, 16), 113, 128 + 8 * 16 * 8))
        self.assertEqual((struct.unpack_from('<I', b, 112)[0], len(b)), (0xFE00, 128 + 6 * 4 * 4 * 8))
        self.assertTrue((np.frombuffer(a, np.float16, offset=128).reshape(8, 16, 4)[..., :3] == self.picture[:8, :16]).all())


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
            for step in ('tile_sky.py', 'web_sky.py'):
                run_tiles.tb.sha256 = lambda f: 'changed' if Path(f).name == step else real(f)
                self.assertNotEqual(run_tiles.frame_digest(), said, step)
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
        self.assertEqual(rules.year_surface('mat_0123456789ab', 'M_Default_DS', {'stretched': True}), ('Stretched', True))
        self.assertEqual(rules.year_surface('mat_0123456789ab', 'M_Default_Mask', {'stretched': True})[0], 'Mask')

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

    def test_trodden_ground_casts_no_shadow_on_the_grass_under_it(self):
        for name in ('fair_street_worn_9361c8c3d251', 'ground_e24_nm60_baked_from_above', 'water_surface_1a27d2f377fa'):
            self.assertTrue(tiles_bundle.lies_flat(name), name)
        for name in ('fair_street_94edde0707fc', 'fair_photo_b3c770f85791'):
            self.assertFalse(tiles_bundle.lies_flat(name), name)
        for file in ('import_tiles.py', 'verify_tiles.py'):
            self.assertIn('tb.lies_flat(', (SLICE / file).read_text())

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
        self.assertEqual(rules.year_surface('fair_street_worn_2a31a572f375', 'M_Default_Opaque'), ('FairStreetWorn', False))
        self.assertEqual(rules.year_surface('street-grid-walk', 'M_Default_Opaque'), ('Opaque', False))

    def test_trodden_ground_is_left_out_where_the_web_leaves_it_out(self):
        self.assertEqual(web_paving.rim_code(web_paving.read()), 'return Edge < 0.55 + 0.9 * Dust + 0.35 * Grit ? 0.0 : 1.0;')
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'fair-paving-1893.js'
            f.write_text(web_paving.SOURCE.read_text().replace('vFairEdge < .55', 'vFairEdge < RIM'))
            with self.assertRaises(ValueError):
                web_paving.read(f)


class Name(str):
    """Whatever the engine has a name for: its words hang together by dots, and called it makes a Thing."""
    def __getattr__(self, k):
        if k.startswith('__'):
            raise AttributeError(k)
        return Name(k)

    def __call__(self, *a, **k):
        return Thing(str(self))


class Thing:
    """A piece of a pretended engine: keeps what it is told."""
    def __init__(self, kind, name='', **props):
        self.kind, self.name, self.props = kind, name, props

    def set_editor_property(self, k, v):
        self.props[k] = v

    def get_editor_property(self, k):
        return self.props.get(k) or self.props.setdefault(k, Thing(k))

    def __getattr__(self, k):
        if k.startswith('__'):
            raise AttributeError(k)
        if k in ('get_name', 'get_path_name', 'get_class'):
            return lambda: self if k == 'get_class' else self.name or self.kind
        return lambda *a, **kw: Thing(k)


class Engine:
    """tile_materials.py run as it stands in an engine that only writes down what it is asked to build: {surface: its nodes and joins} and what
    each instance is given. What a pixel comes to is not seen here; that a surface asks for something, and that it reaches the light, is."""
    def __init__(self, year, materials, patches=None, leaves=None):
        self.masters, self.given = {}, {}
        engine = types.ModuleType('unreal')
        engine.__getattr__ = lambda k: Name(k)
        engine.load_asset = lambda path: Thing('asset', str(path).split('/')[-1])
        engine.log = engine.log_warning = lambda *a: None
        engine.LinearColor = lambda *a: tuple(a)
        made = lambda name, *a: self.masters.setdefault(name, Thing('material', name, nodes=[], joins=[], ends={}))
        engine.AssetToolsHelpers = types.SimpleNamespace(get_asset_tools=lambda: types.SimpleNamespace(create_asset=made, import_asset_tasks=lambda tasks: None))

        class Edits:
            @staticmethod
            def create_material_expression(m, kind, x, y):
                e = Thing(str(kind).replace('MaterialExpression', ''), m=m, into={})
                m.props['nodes'].append(e)
                return e

            @staticmethod
            def connect_material_expressions(a, out, b, pin):
                b.props['into'][pin] = (a, out)
                return True

            @staticmethod
            def connect_material_property(e, out, prop):
                e.props['m'].props['ends'][str(prop)] = (e, out)
                return True

            @staticmethod
            def get_material_instance_scalar_parameter_value(mi, k):
                return 0.0
        for what in ('scalar', 'vector', 'texture'):
            setattr(Edits, f'set_material_instance_{what}_parameter_value', staticmethod(lambda mi, k, v: self.given.setdefault(mi.name, {}).update({str(k): v})))
        Edits.set_material_instance_parent = staticmethod(lambda mi, m: self.given.setdefault(mi.name, {}).update(parent=m.name))
        Edits.update_material_instance = Edits.recompile_material = staticmethod(lambda m: None)
        engine.MaterialEditingLibrary = Edits
        instance = lambda path: types.SimpleNamespace(asset_class_path=types.SimpleNamespace(asset_name='MaterialInstanceConstant'), get_asset=lambda: Thing('instance', path.split('/')[-1], parent=Thing('material', 'M_Default_Mask_DS' if 'timber_' in path else 'M_Default_Opaque')))
        engine.EditorAssetLibrary = types.SimpleNamespace(does_asset_exist=lambda p: False, list_assets=lambda p, **k: [f'{p}/{p.split("/")[-1]}'], find_asset_data=instance, load_asset=engine.load_asset)
        engine.EditorLoadingAndSavingUtils = types.SimpleNamespace(save_packages=lambda *a: True)
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / 'MANIFEST.json').write_text(json.dumps({'materials': materials, 'grid': {'tile_m': 200}}))
            job = Path(d) / 'job.json'
            job.write_text(json.dumps({'root': '/Game/WebSlice/x', 'year': year, 'export': d, 'surfaces_result': f'{d}/result.json', 'dress': [f'materials/{k}' for k in materials], 'web_patches': patches, 'leaves': leaves}))
            kept = {k: v for k, v in sys.modules.items() if k not in ('tile_fair33', 'tile_patches')}
            with mock.patch.dict(sys.modules, {**kept, 'unreal': engine}, clear=True), mock.patch.dict('os.environ', TILES_JOB=str(job)):
                runpy.run_path(str(SLICE / 'tile_materials.py'))
            self.errors = json.loads((Path(d) / 'result.json').read_text())['errors']

    def behind(self, master, prop):
        """Every node that what the surface gives as `prop` is worked out from, the last one first."""
        got, ask = [], [self.masters[master].props['ends'][prop][0]]
        while ask:
            e = ask.pop(0)
            if e not in got:
                got.append(e)
                ask += [a for a, _ in e.props['into'].values()]
        return got


class WhatASurfaceIsBuiltOf(unittest.TestCase):
    """tile_materials.py in a pretended engine: a helper that nobody calls, or whose answer goes nowhere, is seen here."""
    BARK, FRONT, GABLE, WALL, TRODDEN, WALK = 'bark_012345678010', 'fronts_brick_0123456789ab', 'mat_1123456789ab', 'mat_2123456789ab', 'fair_street_worn_0123456789ab', 'fair_street_1123456789ab'
    TIMBER, STREET = 'timber_leaves_0123456789ab', 'timber_leaves_1123456789ab'
    DAY = {'turn': 0.763, 'wilt': 0.16, 'fresh': 0.0, 'dry': 1.0}

    @classmethod
    def setUpClass(cls):
        with tempfile.TemporaryDirectory() as d:
            patches = web_patches.read(Path(d), '1871')
            cls.engine = Engine('1871', {cls.BARK: {'corner_times': 2}, cls.FRONT: {'over': {'match': [1.5, 1.25, 1.1], 'lift': 1 / 45}}, cls.GABLE: {'stretched': True}, cls.WALL: {},
                                         cls.TRODDEN: {'paving': 'worn', 'second': 'fairEdge'}, cls.WALK: {'paving': 'worn'}, cls.TIMBER: {}, cls.STREET: {'card_from_m': 44}}, patches, cls.DAY)

    def test_nothing_is_refused(self):
        self.assertEqual(self.engine.errors, [])

    def test_a_bright_corner_counts_as_often_as_the_export_says(self):
        self.assertEqual(self.engine.given[self.BARK]['CornerTimes'], 2.0)
        self.assertNotIn('CornerTimes', self.engine.given[self.WALL])
        reads = [e for e in self.engine.behind('M_Year_Opaque', 'MP_BASE_COLOR') if e.props.get('parameter_name') == 'CornerTimes']
        self.assertEqual([e.props['default_value'] for e in reads], [1.0])

    def test_a_shop_front_is_told_its_match_and_its_lift(self):
        self.assertEqual(self.engine.given[self.FRONT]['CornerOver'], (1.5, 1.25, 1.1, 1 / 45))
        self.assertEqual(self.engine.given[self.FRONT]['parent'], 'M_Year_Front1871Brick')
        self.assertTrue(any(e.props.get('parameter_name') == 'CornerOver' for e in self.engine.behind('M_Year_Front1871Brick', 'MP_BASE_COLOR')))

    def test_a_piece_drawn_out_has_its_light_set_right_to_the_end(self):
        self.assertEqual(self.engine.given[self.GABLE]['parent'], 'M_Year_Stretched')
        last, sum_, *_ = lies = self.engine.behind('M_Year_Stretched', 'MP_NORMAL')
        self.assertEqual((last.kind, last.props['transform_type'], sum_.props.get('code')), ('Transform', 'TRANSFORM_TANGENT', web_fair33.STRETCHED))
        self.assertEqual(sorted(sum_.props['into']), ['N', 'X', 'Y', 'Z'])
        self.assertTrue(any(e.props.get('parameter_name') == 'NormalTexture' for e in lies))
        self.assertFalse(any(e.props.get('code') == web_fair33.STRETCHED for e in self.engine.behind('M_Year_Opaque', 'MP_NORMAL')))

    def test_trodden_ground_is_cut_by_how_near_its_rim_it_is(self):
        self.assertEqual((self.engine.given[self.TRODDEN]['parent'], self.engine.given[self.WALK]['parent']), ('M_Year_FairStreetWorn', 'M_Year_FairStreet'))
        self.assertEqual(self.engine.given[self.TRODDEN]['StoneM'], web_paving.read()['stone_m']['worn'])
        m = self.engine.masters['M_Year_FairStreetWorn']
        self.assertEqual(m.props['blend_mode'], 'BLEND_MASKED')
        cut = self.engine.behind('M_Year_FairStreetWorn', 'MP_OPACITY_MASK')
        self.assertEqual(cut[0].props['code'], web_paving.rim_code(web_paving.read()))
        self.assertEqual(sorted(cut[0].props['into']), ['Dust', 'Edge', 'Grit'])
        self.assertTrue(any(e.kind == 'TextureCoordinate' and e.props.get('coordinate_index') == 1 for e in cut))
        self.assertNotIn('MP_OPACITY_MASK', self.engine.masters['M_Year_FairStreet'].props['ends'])

    LEAVES = 'M_Year_Leaves_Crown'

    def crown(self, part, prop, master=LEAVES):
        """The one node of the crown's surface that runs web_leaves' text `part`, among those `prop` is worked out from."""
        code = {**web_leaves.crown(leaves=self.DAY), **web_leaves.read(day=self.DAY)}[part]
        found = [e for e in self.engine.behind(master, prop) if e.props.get('code') == code]
        self.assertEqual(len(found), 1, (part, prop))
        return found[0]

    def test_the_suns_light_in_a_crown_reaches_the_colour_and_what_passes_through(self):
        lit, dusty = self.crown('lit', 'MP_BASE_COLOR'), self.crown('dusty', 'MP_BASE_COLOR')
        last = self.engine.masters[self.LEAVES].props['ends']['MP_BASE_COLOR'][0]
        self.assertEqual((last.kind, last.props['into']['B']), ('Multiply', (lit, '')))      # the beam's own numbers, last of all
        self.assertIs(last.props['into']['A'][0].props['into']['A'][0], dusty)
        self.assertEqual(self.crown('lit', 'MP_SUBSURFACE_COLOR'), lit)
        for end in ('MP_BASE_COLOR', 'MP_SUBSURFACE_COLOR'):      # once each, and the light from within never into a colour
            self.assertEqual([o for e in self.engine.behind(self.LEAVES, end) for a, o in e.props['into'].values() if a is lit], [''])
        self.assertIn((lit, 'Within'), [v for e in self.engine.behind(self.LEAVES, 'MP_EMISSIVE_COLOR') for v in e.props['into'].values()])
        self.assertEqual(dusty.props['into']['Membrane'], (self.crown('leaf', 'MP_BASE_COLOR'), 'Membrane'))
        self.assertEqual(lit.props['into']['Membrane'], (dusty, 'Left'))

    def test_the_light_a_leaf_has_in_any_shade_is_white_at_every_hour(self):
        for master, white in ((self.LEAVES, True), ('M_Year_Leaves_Tree', True), ('M_Year_Leaves', False)):      # reeds and grass hand on the sun's own colour
            with self.subTest(master):
                nodes = self.engine.behind(master, 'MP_EMISSIVE_COLOR')
                self.assertEqual(len([e for e in nodes if e.props.get('code') == web_leaves.WHITE]), int(white))
                for e in nodes:
                    self.assertFalse(white and e.kind == 'Multiply' and any(a.kind in ('SkyLightEnvMapSample', 'Add') for a, _ in e.props['into'].values()))
        orange, white = (LeavesTest.run_ours(web_leaves.WHITE, Day=d)[1] for d in ((1.6, 1.0, 0.5), (1.0, 1.0, 1.0)))
        self.assertAlmostEqual(orange, 1.6 * 0.2126 + 0.7152 + 0.5 * 0.0722, 4)
        self.assertAlmostEqual(white, 1.0, 4)

    def test_a_branch_is_measured_from_its_tree_and_before_the_wind(self):
        limb = self.crown('reach', 'MP_BASE_COLOR').props['into']['Limb'][0].props['into'][''][0]
        here, root = (limb.props['into'][k][0] for k in 'AB')
        self.assertEqual((limb.kind, here.kind, here.props['world_position_shader_offset']), ('Subtract', 'WorldPosition', 'WPT_EXCLUDE_ALL_SHADER_OFFSETS'))
        self.assertEqual((root.kind, root.props['transform_source_type'], root.props['transform_type']), ('TransformPosition', 'TRANSFORMPOSSOURCE_INSTANCE', 'TRANSFORMPOSSOURCE_WORLD'))
        self.assertEqual(root.props['into'][''][0].props['constant'], (0, 0, 0, 1))

    def test_a_street_tree_says_from_where_it_is_a_picture(self):
        self.assertEqual([self.engine.given[k]['parent'] for k in (self.TIMBER, self.STREET)], [self.LEAVES] * 2)
        self.assertEqual(self.engine.given[self.STREET]['CardFrom'], 44.0)
        self.assertNotIn('CardFrom', self.engine.given[self.TIMBER])
        far = self.crown('lit', 'MP_BASE_COLOR').props['into']['Far'][0].props['into'][''][0]
        self.assertEqual(far.props['code'], web_leaves.FAR)
        self.assertEqual(far.props['into']['CardFrom'][0].props['default_value'], web_leaves.NEVER_M)
        off = far.props['into']['Stand'][0].props['into'][''][0]
        self.assertEqual([off.props['into'][k][0].kind for k in 'AB'], ['TransformPosition', 'CameraPositionWS'])      # the whole tree at once, from its foot

    def test_a_leaf_is_as_rough_and_as_glossy_as_its_numbers(self):
        rough, shine = (self.engine.masters[self.LEAVES].props['ends'][k][0] for k in ('MP_ROUGHNESS', 'MP_SPECULAR'))
        gloss = self.crown('gloss', 'MP_ROUGHNESS')
        self.assertEqual([(e.kind, e.props['r'], e.props['g'], e.props['into']['']) for e in (rough, shine)], [('ComponentMask', True, False, (gloss, '')), ('ComponentMask', False, True, (gloss, ''))])


class WhatRenewsAMaterial(unittest.TestCase):
    """run_tiles.py: a year that is already imported is made anew where something it is drawn by has changed."""
    def test_a_changed_sum_of_a_drawn_out_piece_renews_it_and_the_surfaces_alone(self):
        ids = {'mat_1123456789ab': {'stretched': True}, 'mat_2123456789ab': {}}
        m = {'scene': {'id': '1835'}, 'tiles': {}, 'prototypes': {}, 'masters': [], 'files': [], 'materials': ids}
        units = lambda *_: {run_tiles.SURFACES: 's', **{f'materials/{k}': k for k in ids}}
        with mock.patch.object(run_tiles.tb, 'importable', units), mock.patch.object(run_tiles, 'frame_digest', lambda: 'f'), mock.patch.object(run_tiles, 'soft_rule', lambda: 'l'), \
                mock.patch.object(run_tiles, 'grain_rule', lambda y: 'g'), mock.patch.object(run_tiles.slice_rules, 'sky_of', lambda s: ['fair']):
            before = run_tiles.wanted_units(m, 'i', {}, True)
            self.assertEqual(before, run_tiles.wanted_units(m, 'i', {}, True))
            with mock.patch.object(web_fair33, 'STRETCHED', web_fair33.STRETCHED + ' '):
                after = run_tiles.wanted_units(m, 'i', {}, True)
        self.assertEqual({k for k in before if before[k] != after[k]}, {run_tiles.SURFACES, 'materials/mat_1123456789ab'})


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
        for ground in (None, False, True, 'edges'):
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
        self.assertEqual(rules.year_surface('context_sheds_x', 'M_Default_Opaque', said), ('Photo', False))
        self.assertEqual(rules.year_surface('context_ground_edges_x', 'M_Default_Opaque', {'photo': {**said['photo'], 'edge': .75}}), ('PhotoEdge', False))
        self.assertEqual(rules.year_surface('context_grounds_x', 'M_Default_Opaque', {}), ('Opaque', False))


    def test_a_strip_over_two_grounds_says_how_much_of_it_is_there(self):
        edge = web_photos.code(self.r, 'edges')
        self.assertIn('diffuseColor.a = max(chiCover, 0.8 * chiStray) * Edge;', edge)
        self.assertIn('Keep = saturate(diffuseColor.a);', edge)
        self.assertNotIn('chiFray)', edge)


# The same things, worn another way, in the files that make them.
WORN_OTHERWISE = {
    'landmarks.js': [("weather(material, doc.scene === '1871' ? 'structure1871' : 'structure');", "weather(material, 'goods');")], 'dock-heaps-1871.js': [("weather(material, 'heap');", "weather(material, 'goods');")],
    'swing-bridges-1871.js': [("weather(m, 'structure');", "weather(m, 'goods');"), ("weather(material, 'structure');", "weather(material, 'goods');")], 'city-context.js': [("const closeRelief=detail!=='light';", 'const closeRelief=false;')]}


class SurfacesOf1871(unittest.TestCase):
    """What the web's own functions add to a material of 1871 and 1904, in Unreal's language (web_patches.py)."""
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.dir.cleanup)
        cls.got = {y: web_patches.read(Path(cls.dir.name) / y, y) for y in ('1871', '1904')}

    def test_nothing_of_the_webs_language_is_left(self):
        for year, n in (('1871', 27), ('1904', 7)):
            self.assertEqual(len(self.got[year]['surfaces']), n)
            for name, s in self.got[year]['surfaces'].items():
                for a, b in ('{}', '()', '[]'):
                    self.assertEqual(s['code'].count(a), s['code'].count(b), name)
                self.assertIsNone(re.search(r'\b([bi]?vec[234]|mat[234]|fract|mix|mod|varying|uniform|dFdx|dFdy|discard|texture(2D)?)\b|#include|[`$]', s['code']), name)

    def test_every_picture_a_surface_reads_is_there(self):
        for got in self.got.values():
            for name, s in got['surfaces'].items():
                for pin in s['pins']:
                    self.assertTrue(Path(got['pictures'][pin]['file']).is_file(), (name, pin))

    def test_each_surface_has_the_webs_own_wear(self):
        city, mud, coal, road = (self.got[y]['surfaces'][k]['code'] for y, k in (('1871', 'City1871'), ('1871', 'Street1871Dirt'), ('1871', 'Heap1871'), ('1904', 'Macadam1904')))
        self.assertIn('cwAo', city)
        self.assertNotEqual(mud, self.got['1871']['surfaces']['Street1871Plank']['code'])
        self.assertIn('Keep', coal)
        self.assertIn('uChiLimestone = 1.0;', road)
        self.assertIn('uChiLimestone = 0.0;', self.got['1904']['surfaces']['Asphalt1904']['code'])
        self.assertNotIn('chiSeason(', road)      # snow and fallen leaves stay out
        self.assertEqual([k for k, s in self.got['1871']['surfaces'].items() if s['cut']], ['Heap1871'])

    def test_which_materials_wear_them(self):
        n, photo = '_' + 'a' * 12, {'photo': {'scale': 1, 'bump': True, 'soot': True}}
        for name, said, kind in (('city_context_1871_atlas', {}, 'City1871'), ('fronts_brick', {}, 'Front1871Brick'), ('1871_plank_raised', {}, 'Street1871PlankRaised'), ('context_landmarks', photo, 'Landmark'),
                                 ('context_1871_dock_heaps', {'second': 'aHeap'}, 'Heap1871'), ('street_grid_carriageway_macadam', {'second': 'roadMM'}, 'Macadam1904'), ('rail_swing_piers_1871', {}, 'Bridge1871'), ('tree_box', {}, 'TreeBox1871'), ('swing_span_1871', {}, 'Opaque')):      # a span is there only while its bridge stands open
            self.assertEqual(rules.year_surface(name + n, 'M_Default_Opaque', said), (kind, False))
        for name in ('context_1871_dock_heaps', 'context_landmarks', 'street_grid_carriageway_macadam', 'street_grid_carriageway_vitrified_brick'):      # a mesh without the number would answer with another
            self.assertEqual(rules.year_surface(name + n, 'M_Default_Opaque', {}), ('Opaque', False))
        self.assertEqual((web_patches.built('1871'), web_patches.built('1904')), ('Works1871', None))
        self.assertEqual([web_patches.finished(y, k) for y, k in (('1904', 'k12_brick'), ('1871', 'k12_brick'), ('1904', 'k12_slate'))], ['Alley1904Brick', None, None])
        self.assertEqual(web_patches.kits(web_patches.TOWN / 'assets/gltf/house_1628_prairie_coach_house__as_standing_1904.glb'), set(web_patches.FINISH.values()))

    def test_a_pond_is_its_bed_and_a_share_of_the_sky(self):
        pond = self.got['1871']['surfaces']['Pond1871']
        self.assertTrue(pond['shines'] and pond['second'])
        self.assertEqual((pond['code'].count('float3 pond = '), pond['code'].count('uPondSky;')), (2, 1))      # mixed twice; the web's one colour of sky is not looked at
        with self.assertRaises(ValueError):
            web_patches.mirrored('vec3 bed = outgoingLight;', 'a pond')

    def test_a_row_of_the_table_names_a_surface_that_is_made(self):
        said = json.loads((Path(web_patches.__file__).parent / 'web_shaders.json').read_text())['files']
        mine = {r['as'] for f in ('city-weather-1871.js', 'street-surfaces-1871.js', 'weathering.js', 'heap-surfaces-1871.js', 'street-grid.js', 'ponds-1871.js', 'street-trees.js') for r in said[f] if 'as' in r}
        self.assertEqual(mine, {k for g in self.got.values() for k in g['surfaces']} - {'Works1871', *web_patches.FINISH.values()})      # those are worn inside whole models, which are no materials of an export

    # What a surface comes to, in the web's language and in Unreal's, from the corner's numbers to the colour (tools/shader_run_1871.py).
    def both(self, year, name):
        said = self.said(year)
        return shader_run_1871.Both(said['surfaces'][name], said['pictures'], self.got[year]['surfaces'][name], self.three())

    def said(self, year):
        said = json.loads((Path(self.dir.name) / year / 'patches.json').read_text())
        said['pictures']['strip'] = {'wrap': True, 'smooth': True, 'mips': True}
        return said

    def three(self):
        return next((web_patches.WEB / 'vendor').glob('three-*/three.module.js')).read_text()

    def places(self, name, n, seed=7):
        r = random.Random(seed)
        for i in range(n):
            face = ((0, 1, 0), (0, 0, 1), (1, 0, 0), (0, 0, -1), (-.6, 0, .8), (.1, .9, .2))[i % 6]
            at = (r.uniform(-900, 900), r.uniform(3.2, 16), r.uniform(-900, 900))
            eye = tuple(p + 5 * q + u for p, q, u in zip(at, face, (r.uniform(-3, 3), r.uniform(0, 2), r.uniform(-3, 3))))
            first = r.choice((-1., 0., 1., 2., 3., 17., 18.)) if name == 'Landmark' else r.choice((1., 2., 3.)) if name == 'Heap1871' else r.uniform(0, 5)
            yield at, face, eye, {'uv': ((6 + r.random()) / 8, (1 + r.random()) / 8) if i % 3 == 1 else (r.random(), r.random()), 'own': tuple(r.randint(90, 255) / 255 for _ in range(3)), 'second': (first, r.random()), 'time': r.uniform(0, 200)}

    def assertSame(self, got, what):
        for k, v in got.items():
            if k in ('seen', 'bent', 'rough', 'sky', 'kept'):
                a, b = (x if isinstance(x, tuple) else (x,) for x in v)
                self.assertLess(max(abs(p - q) for p, q in zip(a, b)), 1e-4, (what, k, v))

    def test_every_surface_comes_to_what_the_web_draws(self):
        """Axes, metres, pictures turned over, the relief's frame, a remainder below nought, the corner's numbers, a lump left out: whatever is turned round in the translation shows here."""
        for year, got in self.got.items():
            for name in got['surfaces']:
                if name != 'Pond1871':
                    both = self.both(year, name)
                    for at, face, eye, more in self.places(name, 24 if name in ('City1871', 'Heap1871', 'Front1871Brick') else 9):
                        self.assertSame(both.at(at, face, eye, **more), (name, at, face))

    def test_a_tree_box_has_its_earth_and_its_boards(self):
        """The plank frame round a street tree of 1871, in the box's own metres: dark earth between the boards, grain along them (street-trees.js)."""
        box, both, seen = self.got['1871']['surfaces']['TreeBox1871'], self.both('1871', 'TreeBox1871'), {}
        self.assertTrue(box['local'])
        for what, at, face in (('middle', (0.1, 0.03, -0.06), (0, 1, 0)), ('beside a board', (0.395, 0.03, 0.1), (0, 1, 0)), ('top', (0.43, 0.14, 0.2), (0, 1, 0)), ('side', (0.45, 0.1, -0.2), (1, 0, 0)), ('foot', (-0.2, 0.01, 0.45), (0, 0, 1))):
            for step in (0.0005, 0.02):      # at arm's length and from across the street
                got = both.at(at, face, tuple(p + q for p, q in zip(at, (0.4, 1.5, 0.7))), (0, 0), step=step)
                self.assertSame(got, (what, step))
                seen[what, step] = got['seen'][1][0]
        self.assertLess(seen['beside a board', 0.02], 0.7 * seen['middle', 0.02])
        self.assertLess(seen['foot', 0.02], 0.8 * seen['side', 0.02])

    def test_a_remainder_is_never_below_nought(self):
        """GLSL's mod, not C's: west and north of the town's nought a board or a brick is counted as anywhere."""
        for hlsl, glsl, size, v in (('float', 'float', 1, -7.3), ('float2', 'vec2', 2, (-7.3, 2.6)), ('float4', 'vec4', 4, (-7.3, 2.6, -0.2, 5.0))):
            a = shader_run_1871.Shader(f'struct F {{ {web_patches.LIBRARY} }}; F S; return S.gmod(A, 1.7);', 'hlsl', {'A': size}, None, {'strip': None}).run([{'A': v}] * 3, ())[1]
            b = shader_run_1871.Shader(f'{glsl} B = mod(A, 1.7);', 'glsl', {'A': size}, None).run([{'A': v}] * 3, ('B',))[0]['B']
            self.assertEqual((a, min(a if size > 1 else (a,)) >= 0), (b, True))

    def test_the_relief_is_lit_from_above_as_the_webs(self):
        loader = next((web_patches.WEB / 'vendor').glob('three-*/addons/loaders/GLTFLoader.js')).read_text()
        self.assertIn('if ( cachedMaterial.normalScale ) cachedMaterial.normalScale.y *= - 1;', loader)      # where a mesh brings no tangents, and so Both() is given (0.8, -0.8)
        b = (web_patches.TOWN / 'data/context/1871/kit.glb').read_bytes()
        kit = json.loads(b[20:20 + int.from_bytes(b[12:16], 'little')])
        self.assertFalse([1 for m in kit['meshes'] for p in m['primitives'] if 'TANGENT' in p['attributes']])
        self.assertEqual({m['normalTexture']['scale'] for m in kit['materials'] if 'normalTexture' in m}, {0.8})

    def test_a_shop_fronts_corner_is_put_together_again(self):
        """Three bytes of its house's tint, and how far each is above 1 in the fourth (overOf in tile_capture.js): the colour and the seed of its age are the web's."""
        for name in ('Front1871Brick', 'Front1871Stone', 'Front1871Clapboard', 'Front1871Painted'):
            both, match, lift = self.both('1871', name), self.said('1871')['surfaces'][name]['uniforms']['uCwMatch'], 1 / 45
            for i, (at, face, eye, more) in enumerate(self.places(name, 6, 3)):
                tint, steps = ((255, 201 + i, 255), (i % 6, 0, 5 - i % 6)) if i % 2 else ((140 + i, 97, 88), (0, 0, 0))
                more['own'] = tuple((t / 255 + lift * k) * m for t, k, m in zip(tint, steps, match))
                code = (*(t / 255 for t in tint), (steps[0] + 6 * steps[1] + 36 * steps[2]) / 255)
                self.assertSame(both.at(at, face, eye, vertex=code, more={'CornerOver': (*match, lift)}, **more), (name, tint, steps))
        self.assertIn("'CornerOver', unreal.LinearColor(*PAVINGS[name]['over']['match'], PAVINGS[name]['over']['lift'])", (SLICE / 'tile_materials.py').read_text())
        self.assertIn('LIFT = 1 / 45', (SLICE / 'tile_capture.js').read_text())

    def test_a_ponds_shore_runs_on_between_its_corners(self):
        """Without the sky the web's water is the colour here, and what a white sky adds is the share the node asks Unreal to mirror."""
        self.assertIn('aPhoto = Second.x;', self.got['1871']['surfaces']['Pond1871']['code'])
        said, got = self.said('1871'), self.got['1871']['surfaces']['Pond1871']
        dark, white = (shader_run_1871.Both({**said['surfaces']['Pond1871'], 'uniforms': {**said['surfaces']['Pond1871']['uniforms'], 'uPondSky': [v] * 3}}, said['pictures'], got, self.three()) for v in (0, 1))
        for i, (at, _, eye, more) in enumerate(self.places('Pond1871', 12)):
            more['second'] = (-2 - 16 * (0.13 + 0.31 * i), 0)      # metres from the shore, as ponds-1871.js writes them
            a, b = (x.at(at, (0, 1, 0), eye, **more) for x in (dark, white))
            self.assertLess(max(abs(p - q) for p, q in zip(*a['light'])), 1e-4, i)
            share, head, n = b['light'][0][0] - a['light'][0][0], a['shine'] * 0.08, a['bent'][1]
            v = shader_run_1871.unit(tuple(p - q for p, q in zip(eye, at)))
            edge = (1 - max(0.0, shader_run_1871.dot(v, n))) ** 5
            if 0.0006 < head < 0.0799:
                self.assertAlmostEqual(head + (min(1, 50 * head) - head) * edge, share, 3, i)

    def copied(self, d, changes):
        """The web's scripts with some of their lines changed: {file: [(was, now)]}."""
        js = Path(d) / 'web'
        shutil.copytree(web_patches.WEB / 'js', js / 'js')
        (js / 'index.html').write_text((web_patches.WEB / 'index.html').read_text())
        (js / 'vendor').symlink_to(web_patches.WEB / 'vendor')
        for name, rows in changes.items():
            f = js / 'js' / name
            text = f.read_text()
            for was, now in rows:
                self.assertEqual(text.count(was), 1, (name, was))
                text = text.replace(was, now)
            f.write_text(text)
        return js

    def test_what_a_thing_wears_is_read_where_the_web_lays_it_on(self):
        """Another wear in the file that makes the thing is another surface here; a way this cannot read stops the import."""
        with tempfile.TemporaryDirectory() as d:
            web = self.copied(d, WORN_OTHERWISE)
            got, mine = web_patches.read(Path(d) / 'out', '1871', web=web)['surfaces'], self.got['1871']['surfaces']
            self.assertEqual({k for k in got if got[k] != mine[k]}, {'City1871', 'Front1871Stone', 'Landmark', 'Heap1871', 'Bridge1871'})
        for name, was, now in (('dock-heaps-1871.js', "weather(material, 'heap');", "if (!light) weather(material, 'heap');"), ('swing-bridges-1871.js', "weather(m, 'structure');", "weather(m, 'goods');")):      # now and then; one pier otherwise than the next
            with tempfile.TemporaryDirectory() as d:
                with self.assertRaisesRegex(ValueError, name):
                    web_patches.read(Path(d) / 'out', '1871', web=self.copied(d, {name: [(was, now)]}))

    def test_the_lots_are_drawn_from_every_row_that_stands(self):
        rows = self.said('1871')['rows']
        doc = json.loads((web_patches.TOWN / 'data/context/1871.json').read_text())
        self.assertGreater(rows['stand'] + rows['dropped'], len(doc['buildings']))      # the river's lots and the closed street walls with the town's
        self.assertTrue(rows['dropped'] > 0 and rows['named'] > 0, rows)      # those under a named building are gone, and its own ground is there
        with tempfile.TemporaryDirectory() as d:
            web = self.copied(d, {'city-context.js': [('out.containsBuilding = ', 'out.holdsBuilding = ')]})
            with self.assertRaisesRegex(ValueError, 'city-context.js'):
                web_patches.read(Path(d) / 'out', '1871', web=web)

    def test_a_part_the_web_changed_stops_the_import(self):
        said = json.loads((Path(self.dir.name) / '1871/patches.json').read_text())
        for line in ('diffuseColor.rgb *= someNewThing(1.0);', 'diffuseColor.rgb *= texture2DLodEXT(uNew, vMapUv, 0.0).rgb;', '#include <lights_fragment_begin>'):
            s = json.loads(json.dumps(said['surfaces']['Street1871Dirt']))
            s['fragment']['main'] = s['fragment']['main'].rstrip().rstrip('}') + line + '\n}'
            with self.assertRaises(ValueError, msg=line):
                web_patches.surface('Street1871Dirt', s, said['pictures'])
        with tempfile.TemporaryDirectory() as d:
            js = Path(d) / 'web'
            shutil.copytree(web_patches.WEB / 'js', js / 'js')
            (js / 'index.html').write_text((web_patches.WEB / 'index.html').read_text())
            (js / 'vendor').symlink_to(web_patches.WEB / 'vendor')
            f = js / 'js/structure-wear-1871.js'
            f.write_text(f.read_text().replace(f'!(m.metalness > {web_patches.METAL})', '!(m.metalness > 0.4)'))
            with self.assertRaisesRegex(ValueError, 'leaves other metals out'):
                web_patches.read(Path(d) / 'out', '1871', web=js)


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
        self.assertEqual(set(got) | set(web_south.LOTS), set(rules.SOUTH.values()))      # steps, lawns and yards lie over the web's ground: Fair1933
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
            for name, old in (('HALLS', 'float glass = seen * (1. - bar);'), ('CHURCHES', '(viewMatrix*vec4(0.,1.,0.,0.)).xyz')):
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
                self.assertLess(shader_run_1893.unlike(web, here), 0.001, f'{name}: {web} on the web, {here} here')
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
                    self.assertLess(shader_run_1893.unlike(web, here), 0.001, name)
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
            v = shader_run_1893.V((flat * math.cos(turn), high, flat * math.sin(turn)))
            (ray, _), (_, lie, _, _) = water.both((4800 + 7.3 * i, 0.19, 11900 + 3.1 * i), v, (15.0, 60.0, 150.0)[i % 3], (0.1 * math.sin(i), 0.1 * math.cos(i)), 1.7 * i)
            sees = shader_run_1893.WORKS['reflect'](shader_run_1893.V(-x for x in v.v), lie)
            still = shader_run_1893.V((-v.v[0], v.v[1], -v.v[2]))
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


GROUND33 = {'ground': True, 'strength': 1.0, 'relief': 1.0, 'rough': 1.0, 'broad': 0.5, 'crack': 0.0, 'oil': 0.2, 'seam': 0.0, 'layer': 2}


class Fair1933(unittest.TestCase):
    """1933's grounds, walks, finishes, fence and show windows are the text the web's own functions end up with (web_fair33.py)."""
    MATERIALS = {
        'fair_surface33_aa_1': {'surface': {**GROUND33, 'wear': True}}, 'fair_surface33_bb_1': {'surface': {**GROUND33, 'ground': False, 'codes': True, 'light': True}},
        'fair_surface33_cc_1': {'surface': {**GROUND33, 'ground': False, 'codes': True, 'uv': True}}, 'fair_yard33_surface33_dd_1': {'surface': GROUND33}, 'fair_lawn33_surface33_dd_1': {'surface': GROUND33},
        'fair_steps33_surface33_dd_1': {'surface': {**GROUND33, 'ground': False}}, 'fair_fence33_surface33_ee_1': {'surface': {**GROUND33, 'ground': False}},
        'fair_finish33_1': {'numbers': 'x'}, 'fair_finish33_2': {'numbers': 'x', 'sheet': True}, 'showroom_glass_1933_1': {},
        **{f'fair_walk33_surface33_{k}_1': {'paving': k, 'surface': {**GROUND33, 'wear': k not in ('path', 'edging')}} for k in ('court', 'terrace', 'promenade', 'path', 'edging', 'sidewalk', 'road', 'drive')}}

    @classmethod
    def setUpClass(cls):
        cls.got = web_fair33.build(cls.MATERIALS)

    def test_each_is_whole_and_in_unreals_words(self):
        self.assertEqual({k.split('_')[0] for k in self.got['codes']}, set(web_fair33.KINDS.values()))
        for kind, c in self.got['codes'].items():
            web_fair33.checked(c['code'], kind)
            self.assertNotRegex(c['code'], r'\bmod\(|#')
            for t in c['textures']:
                self.assertIn(f'Texture2D{"Array" if t in web_fair33.STACKS else ""} {t}', c['code'], kind)

    def test_what_a_walk_is_given(self):
        w = {k.split('_')[3]: v for k, v in self.got['walks'].items()}
        self.assertEqual(w['road']['Tint'][3], 0.0)
        self.assertNotEqual(w['drive']['Tint'], w['road']['Tint'])      # the drive by the lake is another tar
        self.assertEqual(w['road']['Walk'][3], 0.0)                     # a street brings its relief as a picture
        self.assertGreater(w['court']['Walk'][3], 0.0)                  # cement takes its bumps from its own colours

    def test_a_line_that_moved_stops_the_import(self):
        said, fin = web_fair33.asked('ground'), web_fair33.asked('finish')
        tried = ((web_fair33.ground, ({**said, 'surface': {**said['surface'], 'fragment': said['surface']['fragment'] + '\n#if S33_NEW > 2\n#endif'}}, ['ground'])),
                 (web_fair33.ground, (said, ['ground', 'light'], 'road')),
                 (web_fair33.finish, ({'finish': {**fin['finish'], 'fragment': fin['finish']['fragment'].replace(web_fair33.GLOW, '')}}, False)),
                 (web_fair33.finish, ({'finish': {**fin['finish'], 'fragment': fin['finish']['fragment'].replace(web_fair33.NIGHT[0], 'if(true) {')}}, False)))
        for f, given in tried:
            with self.assertRaises(ValueError):
                f(*given)
        with tempfile.TemporaryDirectory() as d:
            for of, name, old in ((web_fair33, 'EDGES', 'varying vec3 vSheet;'), (web_fair33, 'SHOWROOMS', "'#include <opaque_fragment>'"), (web_south, 'FABRIC', 'function tufts(')):
                real, f = getattr(of, name), Path(d) / name
                self.assertIn(old, real.read_text(), name)
                f.write_text(real.read_text().replace(old, 'somethingElse('))
                try:
                    setattr(of, name, f)
                    with self.assertRaises(ValueError):
                        web_fair33.build(self.MATERIALS)
                finally:
                    setattr(of, name, real)

    def test_which_materials_wear_them(self):
        for name, r in self.MATERIALS.items():
            parent = 'M_Default_Blend' if name.startswith('showroom') else 'M_Default_Opaque'
            self.assertEqual(rules.year_surface(name, parent, r)[0], web_fair33.look(name, r).split('_')[0])
        # an export from before its numbers keeps the plain colour, and a promise of it is broken
        self.assertEqual(rules.year_surface('fair_finish33_1', 'M_Default_Opaque', {})[0], 'Opaque')
        kept = {'materials': {'fair_finish33_1': {'numbers': 'x'}}, 'web_shaders': {'claims': {'fair_finish33_1': 'Finish1933'}}}
        self.assertEqual(rules.broken_promises(kept), [])
        self.assertEqual(len(rules.broken_promises({**kept, 'materials': {'fair_finish33_1': {}}})), 1)

    # Both texts worked out for one spot (shader_run_1933.py): a body that leans, turned and stretched, seen from an eye that is turned too.
    def spot(self, normal=(0.2, 0.3, 0.93), stretch=(2.0, 3.0, 1.5), at=(0.31, -0.22, 0.41), turn=0.6, lies=(1990.0, 2.0, 5260.0), colour=(0.8, 0.7, 0.6)):
        D, vec3, unit = sums.D, sums.made(3), sums.WORDS['normalize']
        n = unit(vec3(*normal))
        a = unit(sums.cross(n, vec3(0.3, 0.8, 0.1)))      # a pixel to the right and one up, on the face
        b = sums.cross(n, a)
        place = vec3(*(D(p, a.c[i].v * 0.004 + b.c[i].v * 0.001, b.c[i].v * 0.005) for i, p in enumerate(at)))
        c, s = math.cos(turn), math.sin(turn)
        axes = [vec3(c, 0, -s) * stretch[0], vec3(0, 1, 0) * stretch[1], vec3(s, 0, c) * stretch[2]]
        world = sums.M(axes) * place + vec3(*lies)
        out = unit(sums.M([unit(x) for x in axes]) * vec3(*(n.c[i] / stretch[i] for i in range(3))))
        e, f = unit(vec3(0.8, 0.1, -0.5)), vec3(0.1, 1, 0.2)
        g = unit(sums.cross(e, f))
        view = sums.M([e, sums.cross(g, e), g]).turned()      # from the town to the eye
        eye = world + out * 3 + vec3(1.1, 1.6, -0.7)
        return dict(n=n, place=place, axes=axes, stretch=vec3(*stretch), world=world, out=out, view=view, eye=vec3(*(x.v for x in eye.c)), lies=vec3(*lies), colour=vec3(*colour))

    FACTOR, SHINE = (0.5, 0.4, 0.3), (0.83, 0.2)

    def on_the_web(self, text, q, on, **more):
        """The web's shader with three's own parts put back, run at the spot: (colour, normal in the town's frame, gloss, metal)."""
        vec3, vec4, three = sums.made(3), sums.made(4), web_fair33.asked('ground')['three']
        put = {'begin_vertex': 'vec3 transformed = position;', 'map_fragment': '#ifdef USE_MAP\nvec4 sampledDiffuseColor = vec4(mapSeen, 1.); diffuseColor *= sampledDiffuseColor;\n#endif',
               'color_fragment': 'diffuseColor.rgb *= vColor;', 'roughnessmap_fragment': 'float roughnessFactor = gloss;', 'metalnessmap_fragment': 'float metalnessFactor = metal;',
               'normal_fragment_maps': three['normal'] if 'USE_BUMPMAP' in on else '', 'emissivemap_fragment': '', 'opaque_fragment': '', 'pars': three['pars']}
        def whole(s, before, after):
            s = before + re.sub(r'#include <(\w+)>', lambda m: put[m[1]], s).replace('void main() {', 'float started = 0.;').rstrip()
            self.assertTrue(s.endswith('}'))
            return web_fair33.resolved(s[:-1] + after, on, 'the web')
        to_eye = lambda v: q['view'] * v      # noqa: E731
        turned = sums.M([*(vec4(x, 0) for x in q['axes']), vec4(q['lies'], 1)])
        given = {'position': q['place'], 'normal': q['n'], 'instanceMatrix': turned, 'modelMatrix': sums.mat(4)(1), 'uv': sums.made(2)(0), 'aSurface33': 0,
                 'viewMatrix': sums.M([*(vec4(c, 0) for c in q['view'].columns), vec4(0, 0, 0, 1)]), 'normalMatrix': q['view'], 'texture': sums.picture, 'texture2D': sums.picture, 'textureGrad': lambda n, a, x, y: sums.picture(n, a),
                 **{k: k for k in ('uS33', 'fairWear', 'fairGrit', 'bumpMap', 'uFairSurfaces')}, **more}
        corner = sums.run(whole(text['vertex'], '', ''), **given)
        here = {**given, **{k: v for k, v in corner.items() if k.startswith(('vS33', 'vFair', 'fairEN', 'vAcross'))}, 'vColor': q['colour'], 'gloss': self.SHINE[0], 'metal': self.SHINE[1], 'faceDirection': 1,
                'vViewPosition': to_eye(q['eye'] - q['world']), 'vNormal': to_eye(q['out']), 'cameraPosition': q['eye'], 'totalEmissiveRadiance': vec3(0), 'mapSeen': more.get('mapSeen', vec3(1)), 'vMapUv': given['uv'], 'vBumpMapUv': given['uv']}
        here['normal'] = to_eye(more.get('laid', q['out']))
        got = sums.run(whole(text['fragment'], (three['pars'] if 'USE_BUMPMAP' in on else '') + f'\nvec4 diffuseColor = vec4({self.FACTOR[0]}, {self.FACTOR[1]}, {self.FACTOR[2]}, 1.);\n', ''), **here)
        return got['diffuseColor'].rgb, q['view'].turned() * got['normal'], got['roughnessFactor'], got['metalnessFactor']

    def in_unreal(self, code, q, numbers=None, turned_over=(), told=(0, 0, 0), uv=(0, 0), laid=None, seen=(1, 1, 1), walk=None):
        """The node's text at the same spot, fed as tile_fair33.py feeds it: centimetres, z up, y to the south."""
        vec3, vec4 = sums.made(3), sums.made(4)
        said = numbers or {}
        def sample(name, sampler, at, *more):
            self.assertEqual(sampler, name + 'Sampler')
            return sums.picture(name, sums.made(2)(at.x, -at.y) if name in turned_over else at)      # the engine's pictures begin at the top
        body = code['code'].replace('(Fair33)0', '0').replace('Lie, Rough, Metal);', '0, 0, 0);')
        inside = body[body.index('{') + 1:body.index('};\nFair33 S')]
        inside = re.sub(r',?\s*(out )?(Texture2D\w*|SamplerState) (\w+)', r', \3', inside)
        pins = {'Base': vec3(*self.FACTOR) * vec3(*seen), 'Map': vec3(*seen), 'Own': q['colour'], 'Told': vec3(*told), 'UV': sums.made(2)(*uv), 'P': (q['world'] - q['eye']).xzy * 100, 'W': q['world'].xzy * 100, 'N': q['out'].xzy,
                'Laid': (laid or q['out']).xzy, 'L': q['place'] * q['stretch'], 'X': q['axes'][0], 'Y': q['axes'][1], 'Z': q['axes'][2], 'Side': 1, 'Shine': sums.made(2)(*self.SHINE), **{k: vec4(*v) for k, v in (walk or {}).items()}}
        k = [said.get(x, 0) for x in web_fair33.NUMBERS]
        space = sums.run(inside + '\nKn = First; Km = Second;\nfloat3 Seen = seen(' + re.search(r'S\.seen\((.*), Lie', code['code'])[1] + ', 0, 0, 0);',
                         First=vec4(*k[:4]), Second=vec4(*k[4:]), Texture2DArraySampleBias=sample, Texture2DSampleBias=sample, Texture2DSampleGrad=sample,
                         View=mock.Mock(MaterialTextureMipBias=0), **pins, **{n + s: n + s for n in code['textures'] for s in ('', 'Sampler')})
        return space['Seen'], space['Bent'].xzy, space['Rough'], space['Metal']

    def test_a_stretched_piece_is_lit_by_the_slope_it_has(self):
        """A gable of one by one by one is drawn out to a shed's low roof. Unreal turns its normal and forgets the stretch; the web does not."""
        for normal, stretch in (((-0.887, 0.46, 0.0), (4.2, 1.1, 6.0)), ((0.887, 0.46, 0.0), (9.0, 3.5, 14.0)), ((0.2, 0.3, 0.93), (2.0, 3.0, 1.5)), ((0.3, 0.9, 0.1), (1.0, 1.0, 1.0))):
            q = self.spot(normal=normal, stretch=stretch)
            engine = sums.M([sums.WORDS['normalize'](x) for x in q['axes']]) * q['n']
            got = sums.run('float3 Lit = ' + web_fair33.STRETCHED[len('return '):], N=engine.xzy, **{k: x.xzy for k, x in zip('XYZ', q['axes'])})['Lit'].xzy
            self.assertTrue(all(abs(float(a) - float(b)) < 1e-6 for a, b in zip(got.c, q['out'].c)), (normal, stretch))
            self.assertEqual(float(sums.WORDS['dot'](engine, q['out'])) < 0.99, stretch != (1.0, 1.0, 1.0))
        self.assertIn('web_fair33.STRETCHED', (SLICE / 'tile_fair33.py').read_text())

    def same(self, web, here, within=2e-3):
        for what, a, b in zip(('colour', 'normal', 'gloss', 'metal'), web, here):
            a, b = ([float(x) for x in (v.c if isinstance(v, sums.V) else [v])] for v in (a, b))
            self.assertTrue(all(abs(p - q) < within for p, q in zip(a, b)), f'{what}: {a} on the web, {b} in Unreal')

    FACES = {'across': (0.2, 0.3, 0.93), 'along': (0.93, 0.3, 0.2), 'above': (0.2, 0.93, 0.3)}

    def test_a_ground_or_a_body_comes_to_what_the_web_comes_to(self):
        for project, more in (('object', {}), ('object', {'codes': True}), ('object', {'light': True}), ('ground', {}), ('ground', {'wear': True}), ('ground', {'codes': True, 'wear': True}), ('ground', {'light': True, 'wear': True}), ('uv', {'codes': True})):
            opts = {'project': project, **more, 'layer': 4, 'strength': 0.8, 'relief': 0.9, 'rough': 0.6, 'broad': 0.2, 'crack': 0.45, 'oil': 0.3, 'seam': 0.25}
            got = subprocess.run(['node', '--no-warnings', str(web_fair33.SCRIPT), str(web_fair33.WEB.parent), 'surface', json.dumps(opts)], capture_output=True, text=True, check=True)
            web, flags = json.loads(got.stdout), [k for k in (project, *more) if k != 'object']
            code = web_fair33.ground(web_fair33.asked('ground'), flags)
            for face, normal in self.FACES.items():
                for layer in (0, 1, 2, 4) if not more.get('codes') else (1, 2, 6, 7, 20, -1):
                    for lies in ((1990.0, 2.0, 5260.0), (1918.0, 2.0, 5233.0)):      # a patch; a patch, a crack and oil at once
                        with self.subTest(project=project, face=face, layer=layer, lies=lies, **more):
                            q, D = self.spot(normal, lies=lies), sums.D
                            uv = (D(3.3, 0.004, 0.001), D(1.7, 0.0005, 0.006))
                            code_ = layer + 2 if more.get('codes') else 0
                            on = {'USE_INSTANCING': True, **({} if more.get('codes') else {'S33_LAYER': layer})}
                            self.same(self.on_the_web(web, q, on, uv=sums.made(2)(uv[0] + 8 * 5, uv[1]) if project == 'uv' else sums.made(2)(*uv), aSurface33=code_),
                                      self.in_unreal(code, q, {**opts, 'layer': layer}, told=(5 if project == 'uv' else 0, code_, 0), uv=uv))

    def test_a_body_has_its_grain_along_its_own_sides(self):
        # the fault of 1 January: a wall, a car or a coach took the ground's map, and so streaks down every upright face
        for flags in ([], ['codes']):
            code = web_fair33.ground(web_fair33.asked('ground'), flags)['code']
            self.assertIn('vS33P = s33Pos.zy', code)
            self.assertNotIn('s33World', code)
            self.assertNotIn('s33Two', code)
        self.assertIn('metalnessFactor = .8', code)
        said = web_fair33.asked('ground')
        for part in ('vertex', 'fragment'):
            with self.assertRaisesRegex(ValueError, 'S33_GROUND'):
                web_fair33.ground({**said, 'surface': {**said['surface'], part: '#define S33_GROUND\n' + said['surface'][part]}}, [])

    def test_a_walk_comes_to_what_the_web_comes_to(self):
        said, D = web_fair33.asked('ground'), sums.D
        over = {k for w in said['walks'].values() for k, u in w['uniforms'].items() if isinstance(u, dict) and 'picture' in u and u['flipY']}
        self.assertEqual(over, {'fairGrit'})
        for paving in web_fair33.WALKS:
            w = said['walks'][web_fair33.ASKED.get(paving, paving)]
            flags = [f.lower() for f in re.findall(r'^#define S33_(GROUND|WEAR)$', w['fragment'], re.M)]
            code, u = web_fair33.ground(said, flags, paving), web_fair33.walk_numbers(said, paving)
            numbers = {k.lower(): float(v) for k, v in re.findall(r'^#define S33_([A-Z]+) ([\d.]+)$', w['fragment'], re.M)}
            on = {'USE_BUMPMAP' if w['bump'] else 'USE_NORMALMAP': True, **({} if paving == 'drive' else {'USE_MAP': True})}
            for lies in ((1990.0, 0.0, 5260.0), (2223.4, 0.0, 4480.3), (2240.9, 0.0, 4391.2), (2101.3, 0.0, 3822.7)):
                for normal in ((0, 1, 0), (0.28, 0, 0.96)) if paving == 'edging' else ((0, 1, 0),):
                    with self.subTest(paving=paving, lies=lies, normal=normal):
                        down = D(0.04, 0.001, 0.003) if not normal[1] else 0      # metres below the head of the lip
                        q = self.spot(normal, (1, 1, 1), turn=0, lies=lies)
                        f, (c, s) = said['fold'], said['grid']
                        if not normal[1]:
                            shade = f['top'] - (f['top'] - f['low']) * down / f['drop']
                            q['colour'] = sums.made(3)(shade, shade, shade)
                        e, north = q['world'].x + q['out'].x * down, -q['world'].z - q['out'].z * down      # where fair-curbs.js puts the picture
                        uv = sums.made(2)(c * e - s * north, s * e + c * north)
                        laid = sums.WORDS['normalize'](q['out'] + sums.made(3)(0.1, 0.02, -0.07))      # a street brings a relief of its own
                        seen = sums.made(3)(0.9, 0.85, 0.8)
                        given = {k: (sums.made(len(v))(*v) if isinstance(v, list) else k) for k, v in w['uniforms'].items()}
                        self.same(self.on_the_web(w, {**q, 'place': q['world']}, on, **given, instanceMatrix=sums.mat(4)(1), uv=uv, aAcross=0.4, mapSeen=seen, bumpScale=w['bump'], laid=laid),
                                  self.in_unreal(code, q, numbers, over, told=(0.4, 0, 0), uv=uv.c, laid=laid, seen=(1, 1, 1) if paving == 'drive' else [float(x) for x in seen.c], walk=u), 4e-3)

    def test_a_finish_comes_to_what_the_web_comes_to(self):
        said, D = web_fair33.asked('finish'), sums.D
        # what the export puts at a corner, by its own line
        pair = re.search(r'const pair = \(v\) => (\[.*?\]);', (SLICE / 'tile_capture_fair33.js').read_text())[1]
        for sheet in (False, True):
            code = web_fair33.finish(said, sheet)
            for face, normal in self.FACES.items():
                for layer, role, facing, tilt in ((0, 0, 200, 63), (1, 2, 17, 90), (5, 9, 130, 191), (6, 0, 64, 20), (7, 1, 3, 126), (9, 3, 255, 0), (10, 15, 99, 63), (13, 0, 0, 128 + 40), (15, 4, 31, 100)):
                    with self.subTest(sheet=sheet, face=face, layer=layer):
                        q = self.spot(normal)
                        finish, height = role * 16 + layer, 9
                        x, y = eval(pair, {'v': finish * 65536 + facing * 256 + tilt, 'HALF': web_fair33.HALF})      # noqa: S307
                        self.assertTrue(-2048 < x < 2049 and -2048 < y < 2049)
                        uv = (D(0.2, 0.001, 0.0002), D(0.7, 0.0001, 0.002))
                        on = {'USE_INSTANCING': True, 'USE_COLOR': True, **({'USE_MAP': True} if sheet else {})}
                        given = {**{k: 0 for k in said['finish']['uniforms']}, 'uFairSurfaces': 'uFairSurfaces', 'uFairGain': 1}
                        vec2 = sums.made(2)
                        web = self.on_the_web(said['finish'], q, on, **given, uv=vec2(*uv), aFairFinish=vec2(finish, height), aFairFrame=vec2(facing, tilt))
                        self.same(web, self.in_unreal(code, q, told=(x, y, height / 255), uv=uv))

    def test_the_sums_see_a_slip(self):
        # a text that is wrong in one sign, one matrix, one axis or one number must not pass for the web's
        said, D, numbers = web_fair33.asked('ground'), sums.D, {'strength': 1, 'relief': 1, 'rough': 1, 'layer': 1}
        flat, leans = self.spot((0, 1, 0), (1, 1, 1), turn=0, lies=(2223.4, 0.0, 4480.3)), self.spot()
        court = (web_fair33.ground(said, ['ground', 'wear'], 'court'), flat, dict(numbers=numbers, turned_over={'fairGrit'}, uv=(flat['world'].x / 8, flat['world'].z / 8), walk=web_fair33.walk_numbers(said, 'court')))
        rails = (web_fair33.ground(said, ['uv', 'codes']), leans, dict(numbers=numbers, told=(5, 3, 0), uv=(D(3.3, 0.004, 0.001), D(1.7, 0.0005, 0.006))))
        wall = (web_fair33.ground(said, []), leans, dict(numbers=numbers))
        brick = (web_fair33.finish(web_fair33.asked('finish'), False), leans, dict(told=(-2035, 64, 9 / 255)))
        for name, (code, q, given), change in (
                ('down for up', rails, lambda s: s.replace('-ddy(', 'ddy(')), ('eights of metres lost', rails, lambda s: s.replace('UV.x += 8', 'UV.x += 7')),
                ('a matrix turned round', court, lambda s: re.sub(r'mul\(([\w.]+), (float2x2\([^)]*\))\)', r'mul(\2, \1)', s)), ('up for south', court, lambda s: s.replace('W.xzy / 100', 'W.xyz / 100')),
                ('a photograph head down', court, lambda s: s.replace('float2(1, -1) * ', '')), ('another axis', wall, lambda s: s.replace('s33Pos.xy', 's33Pos.xz')),
                ('a number unpacked otherwise', brick, lambda s: s.replace('* 4096', '* 4095')), ('the finish turned round', brick, lambda s: s.replace('mul(fairTurn, fairFine.gb-.5)', 'mul(fairFine.gb-.5, fairTurn)'))):
            with self.subTest(name):
                new = change(code['code'])
                self.assertNotEqual(new, code['code'])
                with self.assertRaises(AssertionError):
                    self.same(self.in_unreal(code, q, **given), self.in_unreal({**code, 'code': new}, q, **given), 1e-3)

    def test_a_lip_laid_otherwise_stops_the_import(self):
        whole = (web_fair33.WEB / 'fair-curbs.js').read_text()
        for old, new in (('const du=(uv[2*j+1]-uv[2*i+1])', 'const du=2*(uv[2*j+1]-uv[2*i+1])'), ('const shade=lower?.34:.92;', 'const shade=.9;'), ('colors.push(shade,shade,shade);', 'colors.push(shade,.5,shade);')):
            with self.subTest(old), tempfile.TemporaryDirectory() as t:
                self.assertEqual(whole.count(old), 1)
                web = Path(t) / 'web'
                web.mkdir()
                for p in web_fair33.WEB.parent.iterdir():
                    if p.name != 'js':
                        (web / p.name).symlink_to(p)
                (web / 'js').mkdir()
                for p in web_fair33.WEB.iterdir():
                    if p.suffix == '.js':
                        (web / 'js' / p.name).write_text(whole.replace(old, new) if p.name == 'fair-curbs.js' else p.read_text())
                with mock.patch.object(web_fair33, 'WEB', web / 'js'), self.assertRaisesRegex(ValueError, 'lip otherwise'):
                    web_fair33.node('ground')

    def test_a_stack_of_pictures_is_one_file(self):
        raw = bytes(range(256)) * 4
        f = web_fair33.dds(raw, 8, 8, 4)
        self.assertEqual((len(f), f[:4], f[84:88], int.from_bytes(f[140:144], 'little')), (148 + 1024, b'DDS ', b'DX10', 4))
        with self.assertRaises(ValueError):
            web_fair33.dds(raw, 8, 8, 3)


class TownTurf(unittest.TestCase):
    def test_only_1835_has_a_town_of_short_turf(self):
        with tempfile.TemporaryDirectory() as d:
            t = ground_grain.turf(Path(d), 1835)
            self.assertIsNone(ground_grain.turf(Path(d), 1904))
            self.assertTrue(Path(t['file']).is_file() and Path(t['mask']['file']).is_file())
        self.assertTrue(0.2 < t['mean'] < 0.6 and all(a < b for a, b in zip(t['dark'], t['light'])))
        self.assertTrue(ground_grain.turf_files(1835))
        self.assertEqual(ground_grain.turf_files(1904), [])

    def test_the_far_prairie_takes_its_colours_from_the_web(self):
        """What the web lays over the ground with the distance: by its own map, numbers and patches, and refused when the map or the web's lines are not what they were."""
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            sward = {'file': 'ground.bin', 'w': 2, 'h': 1, 'box': [0, 0, 32, 16], 'start_m': 7.6, 'full_m': 31, 'streak': 0.7, 'grain_m': 18, 'gain': [0.82, 0.88, 0.64], 'tint': [1, 1, 1]}
            good = bytes((0, 0, 0, 0, 120, 140, 90, 200))
            (d / 'ground.bin').write_bytes(good)
            got = ground_grain.far(d, sward, d)
            self.assertEqual((got['grain_m'], *(Path(x['file']).read_bytes()[:4] for x in (got, got['patches'], got['none']))), (18, *[b'\x89PNG'] * 3))
            self.assertEqual(got['patches']['metres'], int(re.search(r'MACRO_M = (\d+)', (ground_grain.WEB / 'prairie-macro.js').read_text())[1]))
            for wrong in (bytes((9, 9, 9, 0)) * 2, good[:4]):
                (d / 'ground.bin').write_bytes(wrong)
                with self.assertRaises(ValueError):
                    ground_grain.far(d, sward, d)
            (d / 'ground.bin').write_bytes(good)
            web = (ground_grain.WEB / 'terrain.js').read_text()
            for was, now in (('smoothstep(0.12, 0.34,', 'smoothstep(0.12, 0.35,'), ('vec3(0.07, 0.035, -0.13) * chiMacro.a)', 'vec3(0.07, 0.035, -0.12) * chiMacro.a)')):
                self.assertIn(was, web)
                (d / 'terrain.js').write_text(web.replace(was, now))
                with self.assertRaises(ValueError):
                    ground_grain.far(d, sward, d, web=d)

    def test_an_export_with_the_far_prairie_in_its_pictures_is_refused(self):
        """Such a year shows the far prairie's green at the visitor's feet: it is exported again, not imported as it is."""
        import run_tiles
        self.assertIsNone(run_tiles.far_layer({}))
        self.assertEqual(run_tiles.far_layer({'far_layer': {'w': 1}, 'plants': {'sward': {}}}), {'w': 1})
        with self.assertRaises(run_tiles.tb.Refused):
            run_tiles.far_layer({'plants': {'sward': {'file': 'sward/far.bin'}}})
        with self.assertRaises(run_tiles.tb.Refused):      # a tile in the town has no far clumps, and its ground was painted all the same
            run_tiles.far_layer({'plants': {'tiles': {'e0_n-1': {}}}})
        self.assertIsNone(run_tiles.far_layer({'far_layer': None, 'plants': {'tiles': {'e0_n-1': {}}}}))

    def test_the_grass_is_lit_as_the_web_lights_it(self):
        """Every number of the grass's light against the line of flora.js it comes from: a change there must be carried, not pass unseen."""
        web = (ground_grain.WEB / 'flora.js').read_text()
        slice_ = Path(ground_grain.__file__).parent
        ours = {n: (slice_ / n).read_text() for n in ('import_plants.py', 'flora_corridor.js')}
        pairs = (   # the web's line, our file, our line
            ('const cardMat = plantMaterial({ uniforms, billboard: true, membrane: 0.30 });', 'flora_corridor.js', 'export const CARD_MEMBRANE = 0.3;'),
            ('const mat = new THREE.MeshLambertMaterial({', 'import_plants.py', 'for what in (P.MP_AMBIENT_OCCLUSION, P.MP_SPECULAR):'),
            ('transmit: 0.74,', 'import_plants.py', '0.74 * max(-nl, 0)'), ('scatter: 0.34,', 'import_plants.py', '0.34 * max(nl, 0)'), ('skyTransmit: 0.05,', 'import_plants.py', 'PI * Sky * 0.05 * filtered'),
            ('tint: [0.66, 1.0, 0.42],', 'import_plants.py', 'float3(0.66, 1.0, 0.42)'),
            ('chiExtra += vec3(.073,.054,.035)*uChiSky*chiHue*min(.47,vChiLit);', 'import_plants.py', 'float3(0.073, 0.054, 0.035) * PI * Sky * hue * min(0.47, Shows * Between)'),
            ('if (vChiBotany.z > 3.05 && vChiBotany.z < 3.5) chiOpen *= .68;', 'flora_corridor.js', 'z > 3.05 && z < 3.5 ? 0.68 : 1'),
            ('chiRoundedN.xz += lean*(stem.b-.5)*.90;', 'import_plants.py', 'float2(n.y, -n.x) * Stem.x * 0.5 * 0.90'),
            ('chiRoundedN = normalize(chiRoundedN + across*(vChiBotany.x-.5)*(.32+.5*fold)*chiResolvable);', 'import_plants.py', 'across * (x - 0.5) * (0.32 + 0.5 * fold) * seen'),
            ('chiLeafSurface *= .84 + (.062*chiRidges+.22*keel+.18*fold)*chiResolvable;', 'import_plants.py', '(0.84 + (0.062 * sin(x * 94.248) + 0.22 * keel + 0.18 * fold) * seen) / 0.922'))
        for line, name, own in pairs:
            self.assertEqual(web.count(line), 1, f'flora.js says it otherwise now: {line}')
            self.assertIn(own, ours[name])
        self.assertNotIn('GLOW_SHARE', ours['import_plants.py'])      # no share set by eye
        # A card (kind 4) turns its face in <begin_vertex>, when three.js has its normal, and is not among the kinds whose normal is set again.
        for line in ("if ((vChiBotany.z > .5 && vChiBotany.z < 3.5) || (vChiBotany.z > 4.5 && vChiBotany.z < 5.5)) {\n  normal =", 'objectNormal.xz = vec2(objectNormal.x * chiF.y + objectNormal.z * chiF.x,'):
            self.assertEqual(web.count(line), 1, f'flora.js says it otherwise now: {line}')
        self.assertLess(web.index(".replace('#include <begin_vertex>'"), web.index('objectNormal.xz = vec2(objectNormal.x * chiF.y'))
        turned = ours['import_plants.py'].split('def far_sward')[1].split('\ndef ')[0]
        self.assertRegex(turned, r"custom\(FAR_LIES,.*P\.MP_NORMAL\)")
        self.assertRegex(turned, r"custom\(FAR_FACES,.*MP_EMISSIVE_COLOR\), 'N'\)")

    def test_a_blade_is_cut_out_where_the_web_cuts_it(self):
        """A lower cut makes every blade of a tuft wider and its tip longer, and a plant on the visitor's own feet fills the picture."""
        web = (ground_grain.WEB / 'flora.js').read_text()
        slice_ = Path(ground_grain.__file__).parent
        ours = {n: (slice_ / n).read_text() for n in ('import_plants.py', 'plants_year.js')}
        for line, name, own in (
                ('float distant = smoothstep(.012,.12,max(fwidth(uv.x),fwidth(uv.y)));', 'import_plants.py', 'smoothstep(0.012, 0.12, max(wide.x, wide.y))'),
                ('if (stem.a < mix(.46,.25,distant)) discard;', 'import_plants.py', 'cut = lerp(0.46, 0.25,'),
                ('float chiClip = mix(abs(vChiFamily - 5.0) < 0.1 ? 0.15 : 0.35,', 'import_plants.py', 'cut = lerp(floor(UV.y * 8) == 2 ? 0.15 : 0.35,'),
                ('0.08, smoothstep(0.04, 0.25, chiFootprint));', 'import_plants.py', '0.08, smoothstep(0.04, 0.25, max(length(a), length(b))))'),
                ('if (eyeAboveRoot > sp.height[1] * 1.25 + WALKER_RADIUS_M) return false;', 'plants_year.js', 'sp.height[1] * 1.25 + WALKER_M'),
                ('const WALKER_RADIUS_M = 0.34;', 'plants_year.js', 'const WALKER_M = 0.34;'),
                ('return sp.width ? mid(sp.width) * 0.5 : Math.min(0.35, mid(sp.height) * 0.16);', 'plants_year.js', 'sp.width ? mid(sp.width) * 0.5 : Math.min(0.35, mid(sp.height) * 0.16)')):
            self.assertEqual(web.count(line), 1, f'flora.js says it otherwise now: {line}')
            self.assertIn(own, ours[name])
        surfaces = (slice_ / 'flora_corridor.js').read_text()
        for kind, cut in (('leaf', '0.35'), ('sward', '0.46'), ('mask', '0.5')):      # what the export says of the same three
            self.assertRegex(surfaces, rf"{kind}: await mk\('flora_{kind}'.*?, {cut}[,)]")

    def test_a_card_is_cut_by_the_webs_own_sum(self):
        """Its three blades are never thinner than a share of a pixel. Cut from a picture of them, a field of cards is thin spikes on bare ground."""
        web = (ground_grain.WEB / 'flora.js').read_text()
        ours = (Path(ground_grain.__file__).parent / 'import_plants.py').read_text()
        card = ours.split('\nCARD = ')[1].split('\nCUT_KIND')[0]
        for line, own in (
                ('} else if (vChiBotany.z > 3.5 && vChiBotany.z < 4.5) {', 'for (int i = 0; i < 3; i++) {'),
                ('vChiDither = fract(sin(dot(floor(chiInst.xz * 64.0), vec2(12.9898, 78.233))) * 43758.5453);', 'frac(sin(dot(floor(O.xy * 0.64), float2(12.9898, 78.233))) * 43758.5453)'),
                ('float bladeX = .5+(vChiBotany.x-.5)/max(.001,1.-vChiBotany.y);', 'x = 0.5 + (UV.x * 2 - 0.5) / max(0.001, 1 - UV.y)'),
                ('float chiPixel = min(0.16, 0.35 * fwidth(bladeX));', 'thin = min(0.16, 0.35 * fwidth(x))'),
                ('float turn = fract(vChiDither*3.71+j*.38);', 'turn = frac(own * 3.71 + i * 0.38)'),
                ('float top = i == 1 ? 1.0 : .71+.23*turn;', 't = UV.y / (i == 1 ? 1.0 : 0.71 + 0.23 * turn)'),
                ('+ .11 * sin(t * 3.14159 + j * 2.1 + turn*2.) * t * t;', '(i + 0.5) / 3 + 0.11 * sin(t * 3.14159 + i * 2.1 + turn * 2) * t * t;'),
                ('float halfWidth = 0.13 * pow(max(0.0, 1.0 - t), 0.55)', 'halfWidth = 0.13 * pow(max(0, 1 - t), 0.55) * smoothstep(0, 0.08, t);'),
                ('float edge = abs(bladeX - centre) - max(halfWidth, chiPixel);', 'abs(x - centre) - max(halfWidth, thin)'),
                ('if (chiBladeEdge > 0.0) discard;', 'if (edge > 0) return 0;'),
                ('chiLeafSurface *= 0.84 + 0.16 * smoothstep(0.0, 0.08, -chiBladeEdge);', '(0.84 + 0.16 * smoothstep(0, 0.08, -edge)) / 1.25')):
            self.assertEqual(web.count(line), 1, f'flora.js says it otherwise now: {line}')
            self.assertIn(own, card)
        self.assertRegex(ours, r"CUT_KIND = \{[^}]*'mask': 3\.0")

    def test_a_ground_plant_is_no_lamp_and_no_wall_to_lumen(self):
        """Each plant that is large enough takes a picture in Lumen's store, and the web's plants neither throw light nor keep it off."""
        ours = (Path(ground_grain.__file__).parent / 'import_plants.py').read_text().split("for s in JOB['plant_shapes']:")[1]
        self.assertRegex(ours, r"for what in \('affect_dynamic_indirect_lighting', 'affect_distance_field_lighting'\):\n +comp\.set_editor_property\(what, False\)")
        surfaces = (Path(ground_grain.__file__).parent / 'flora_corridor.js').read_text()
        self.assertIn("return ['mask', (u, v) => [u / 2, v], [FLORET_GAIN, FLORET_GAIN, FLORET_GAIN]]", surfaces)      # a card's half of the picture, and its lift
        self.assertIn('FLORET_GAIN = 1.25;', surfaces)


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

    def test_every_year_mirrors_what_the_webs_ray_meets(self):
        """T-4675: the whole of the small ripple threw the houses on the far bank up into the sky; the web's mirror takes a tenth of it, and none past 120 m."""
        water, V, works = shader_basin.Water(web_water.read(False)), shader_run_1893.V, shader_run_1893.WORKS
        for i in range(36):
            high, turn, far = (0.05, 0.16, 0.4, 0.9)[i % 4], i * 1.1, (8.0, 60.0, 150.0)[i % 3]
            flat, fine = math.sqrt(1 - high * high), (0.2 * math.sin(i), 0.2 * math.cos(i))
            (ray, _), (_, lie, _, _) = water.both((1100 + 7.3 * i, 0.0, -250 + 3.1 * i), (flat * math.cos(turn), high, flat * math.sin(turn)), far, fine)
            sees = works['reflect'](V((-flat * math.cos(turn), -high, -flat * math.sin(turn))), lie)
            if sees.v[1] > 0.004:      # the web holds a ray that dips under the water at its edge; Unreal mirrors none such
                self.assertLess(math.dist(ray.v, sees.v), 1e-6, (i, far))
        lies = lambda fine, far: water.both((1100, 0.0, -250), (0.9, 0.3, 0.2), far, fine)[1][1]
        self.assertAlmostEqual(math.dist(lies((0.2, 0), 10.0).v, lies((0, 0), 10.0).v), 0.1 * 0.2, 3)
        self.assertEqual(math.dist(lies((0.2, 0), 130.0).v, lies((0, 0), 130.0).v), 0)
        for river in (False, True):
            self.assertIn(web_water.hlsl(web_water.read(river)['ripple']), web_water.code(web_water.read(river)))

    def test_the_lagoon_lies_on_1871s_water_where_the_web_finds_it(self):
        basin = web_lagoon.read()
        code = web_water.code(web_water.read(True, lagoon=basin))
        self.assertEqual(code.count('{'), code.count('}'))
        self.assertIsNone(re.search(r'\b(vec[234]|mat2|fract|mix|mod|uniform|cameraPosition|fwidth)\b|CALM|CHOP', code))
        self.assertIn('body = outgoingLight;', code)
        self.assertNotIn('chiLag', web_water.code(web_water.read(True)))
        west = [v for k in basin['uniforms']['uLagoonKnots'] for v in k[::2] if v]
        self.assertTrue(1150 < min(west) < max(west) < 1300)      # Michigan Avenue's made ground to the trestle
        for a, b in (('chiLagCol = mix(chiLagCol, chiLagSky', 'chiLagCol = blend(chiLagCol, uSky'), ('vec2 chiLagP = ', 'vec2 lagP = '), ('float chiLagF = ', 'float chiLagG = ')):
            with self.assertRaises(ValueError, msg=b):
                web_lagoon.code({**basin, 'fragment': basin['fragment'].replace(a, b)})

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
        self.assertAlmostEqual(web_leaves.sky_share(through), 0.58, 2)
        whole = web_leaves.DAY.read_text()
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'time-of-day.js'
            f.write_text(whole.replace('const LEAF_SKY_DAY = 0.22;', 'const LEAF_SKY_DAY = 0.11;'))
            self.assertAlmostEqual(web_leaves.sky_share(through, f), 0.29, 2)
            f.write_text(whole.replace('const LEAF_SKY_DAY', 'const LEAF_SKY_NOON'))
            with self.assertRaises(ValueError):
                web_leaves.sky_share(through, f)

    # A crown's light, in the web's own language and in the one Unreal gets, at the same branch under the same sun.
    SUN = (-0.6724, 0.6840, 0.2828)
    PLACES = (((3.0, 6.0, -1.2), 1.1, 1), ((-4.0, 7.0, 1.5), 1.3, 1), ((-4.0, 7.0, 1.5), 0.55, -1), ((0.2, 9.0, 0.1), 0.9, -1), ((-1.0, 12.0, 2.0), 1.44, 1), ((0.05, 0.1, 0.0), 0.3, 1))
    COLOUR, NORMAL = (0.12, 0.23, 0.045), (-0.36, 0.48, 0.8)

    def web_crown(self, limb, thin, front, near, text=None):
        """What leaf-light.js itself makes of it: its lines as they stand, with a name for each thing three.js hands them."""
        text = text or web_leaves.LIGHT.read_text()
        vertex = text.split('defined(USE_INSTANCING)\n')[1].split('#else')[0]
        end = text.split('float chiLeafFill = 1.0;')[1].split('  // Smoothly darken')[0]
        end = end.replace("${useCrown ? CROWN_SHADE : ''}", text.split('const CROWN_SHADE = /* glsl */ `')[1].split('`;')[0]).replace("${lowSpec ? '' : `", '').replace('${mask}', 'chiMembrane')
        gloss = 'float chiSpray' + text.split('float chiSpray')[1].split('  reflectedLight.indirectSpecular')[0]
        body = 'vec3 chiCrownSide = vec3(0.);\n' + vertex + 'float chiLeafFill = 1.0;' + end + gloss
        for a, b in (('reflectedLight.', ''), ('directionalLights[0].direction', 'Ray'), ('directionalLights[0].color', 'Lit'), ('chiWindFrame * position', 'position'),
                     ('#if NUM_DIR_LIGHTS > 0', ''), ('#endif', ''), ('* mat3(viewMatrix)', ''), ('chiCrownActive', 'true')):
            body = body.replace(a, b)
        have = {'position': limb, 'chiMembrane': thin, 'gl_FrontFacing': front > 0, 'normal': self.NORMAL, 'diffuseColor': (*self.COLOUR, 1.0), 'uLeafSky': 0.22, 'Ray': self.SUN, 'Lit': (3.0, 2.7, 2.1),
                # a sun this strong on the leaf leaves nothing of `chiInterior`, which Unreal does not have
                'directDiffuse': (9.0, 9.0, 9.0), 'indirectDiffuse': (0.0,) * 3, 'directSpecular': (1.0,) * 3, 'vViewPosition': near}
        kinds = {k: len(v) if isinstance(v, tuple) else 1 for k, v in have.items()}
        return shader_run_1871.Shader(shader_run_1871.bare(body), 'glsl', kinds, None).run([dict(have)] * 3, ('directDiffuse', 'indirectDiffuse', 'directSpecular'))[0]

    DRY = {'turn': 0.763, 'wilt': 0.16, 'fresh': 0.0, 'dry': 1.0}      # 1871, 8 October, as season.js works it out

    @staticmethod
    def run_ours(code, want=(), **have):
        return shader_run_1871.Shader(shader_run_1871.bare(code), 'hlsl', {k: len(v) if isinstance(v, tuple) else 1 for k, v in have.items()}, None).run([dict(have)] * 3, want)

    def our_crown(self, limb, thin, front, near, said=None, far=0.0):
        said, run = said or web_leaves.crown(), self.run_ours
        x = lambda v, k=1: (v[0] * k, v[2] * k, v[1] * k)      # noqa: E731, Unreal counts centimetres, and its third number is the height
        lies = {'N': x(self.NORMAL), 'Front': front}
        side = run(said['reach'], Limb=x(limb, 100))[1]
        left, colour = run(said['dusty'], ('Left',), Colour=self.COLOUR, Membrane=thin, Left=0.0, **lies)
        out, beam = run(said['lit'], ('Within',), Colour=colour, Membrane=left['Left'], chiCrownSide=side, L=x(self.SUN), Far=far, Within=(0.0,) * 3, **lies)
        rough, shine = run(said['gloss'], Membrane=thin, Near=x(near, 100), Far=far, **lies)[1]
        return beam, tuple(v / web_leaves.in_days_light() for v in out['Within']), rough, shine * 2

    def crowns_apart(self, **more):
        worst = 0
        for limb, thin, front in self.PLACES:
            for near in ((4.0, 1.0, 2.0), (20.0, 3.0, -6.0), (300.0, 5.0, 40.0)):
                web, (beam, inner, _, shine) = self.web_crown(limb, thin, front, near), self.our_crown(limb, thin, front, near, **more)
                worst = max(worst, *(abs(a / 9 - b) for a, b in zip(web['directDiffuse'], beam)), *(abs(a - b) for a, b in zip(web['indirectDiffuse'], inner)), abs(web['directSpecular'][0] - shine))
        return worst

    def test_a_crown_is_lit_as_on_the_web(self):
        self.assertLess(self.crowns_apart(), 1e-3)
        sunny, shady = (self.our_crown(p, 1.3, 1, (20.0, 0.0, 0.0)) for p in ((-6.0, 6.0, 2.5), (6.0, 6.0, -2.5)))
        self.assertAlmostEqual(sunny[0][0], 1.94, 2)        # the sunward edge: the web's own numbers for the beam, red and blue
        self.assertAlmostEqual(sunny[0][2], 0.88, 2)
        self.assertLess(shady[0][0], shady[0][2])           # the far side of it is cooler
        self.assertGreater(sunny[1][1], 2 * shady[1][1])

    def test_a_crown_lit_otherwise_is_noticed(self):
        said = web_leaves.crown()
        for part, a, b in (('lit', 'float3(1.94,1.49,.88)', 'float3(1.94,1.49,.98)'), ('lit', 'side+.31*reach', 'side'), ('reach', 'Limb.xzy', 'Limb.xyz'), ('reach', '/ 100', '/ 1'), ('lit', 'N.xzy', 'N.xyz'), ('gloss', '.54', '.5')):
            with self.subTest(a):
                self.assertIn(a, said[part])
                self.assertGreater(self.crowns_apart(said={**said, part: said[part].replace(a, b)}), 1e-3)

    def test_a_crown_follows_the_web_or_stops(self):
        whole = web_leaves.LIGHT.read_text()
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'leaf-light.js'
            f.write_text(whole.replace('vec3(1.94,1.49,.88)', 'vec3(1.5,1.2,.9)'))
            self.assertIn('float3(1.5,1.2,.9)', web_leaves.crown(f)['lit'])      # another number comes along by itself
            for line in ("mask === 'chiMembrane'", "includes('mat3 chiWindFrame =')", 'chiWindFrame * position', 'if (chiCrownActive && chiCrownSide.z > 0.)', 'directionalLights[0].direction * mat3(viewMatrix)',
                         'float chiLeafFill = 1.0;', 'float chiBladeWeight', 'float chiSpray = ', 'reflectedLight.directDiffuse *='):
                with self.subTest(line):
                    self.assertIn(line, whole)
                    f.write_text(whole.replace(line, 'x'))
                    with self.assertRaises(ValueError):
                        web_leaves.crown(f)
            f.write_text(whole.replace('    vec3 beam = mix(', '    reflectedLight.indirectSpecular *= 2.;\n    vec3 beam = mix('))      # something new in the crown's light
            with self.assertRaises(ValueError):
                web_leaves.crown(f)

    def test_a_street_tree_far_off_is_lit_like_the_webs_picture_of_it(self):
        """tree-cards.js: patchLeafLight(lowSpec): the sky's share of its colour, no crown in the sun's light or the sky's, and roughness 0.94."""
        text = web_leaves.LIGHT.read_text()
        line = text.split('float chiLeafFill = 1.0;')[1].split('${lowSpec')[0].replace('#if NUM_DIR_LIGHTS > 0', '').replace('#endif', '').replace('reflectedLight.', '').replace('${mask}', 'chiMembrane').replace('directionalLights[0].direction', 'Ray')
        for limb, thin, front in self.PLACES:
            have = {'chiMembrane': thin, 'normal': self.NORMAL, 'diffuseColor': (*self.COLOUR, 1.0), 'uLeafSky': 0.22, 'Ray': self.SUN, 'indirectDiffuse': (0.0,) * 3}
            web = shader_run_1871.Shader(shader_run_1871.bare('float chiLeafFill = 1.0;' + line), 'glsl', {k: len(v) if isinstance(v, tuple) else 1 for k, v in have.items()}, None).run([dict(have)] * 3, ('indirectDiffuse',))[0]['indirectDiffuse']
            beam, inner, rough, shine = self.our_crown(limb, thin, front, (80.0, 2.0, 9.0), far=1.0)
            self.assertEqual(tuple(beam), (1, 1, 1))
            self.assertLess(max(abs(a - b) for a, b in zip(web, inner)), 1e-6)
            self.assertEqual((round(rough, 6), shine), (0.94, 1))
        self.assertGreater(self.our_crown((-4.0, 7.0, 1.5), 1.3, 1, (80.0, 2.0, 9.0))[0][0], 1.9)      # the timber keeps its crown's light at every distance
        far = lambda m, start: self.run_ours(web_leaves.FAR, Stand=(m * 60.0, m * 80.0, 900.0), CardFrom=start)[1]      # noqa: E731
        self.assertEqual([far(m, 44.0) for m in (0.0, 42.0, 44.0, 46.0, 400.0)], [0, 0, 0.5, 1, 1])
        self.assertEqual(far(9000.0, web_leaves.NEVER_M), 0)
        self.assertIn('roughness: 0.94,', (web_leaves.WEB / 'tree-cards.js').read_text())
        self.assertIn("patchLeafLight(material, { lowSpec: true, mask: 'chiMembrane' })", (web_leaves.WEB / 'tree-cards.js').read_text())

    def spray_apart(self, day, change=lambda s: s):
        """A spray's and a blade's colour and thinness by leaf-soft.js itself and by what Unreal gets, on a day."""
        text = web_leaves.SOURCE.read_text()
        grade = text.split('// a spray darkens toward its twig')[1].split('\n', 1)[1].split('#endif\n}\n${at}')[0]
        for a, b in (('${LEAF_ROWS.toFixed(1)}', '6.0'), ("${!lowSpec ? `", ''), ("${relief ? 'vMapUv.x<-.5 ? chiBladeId :' : ''}", 'vMapUv.x<-.5 ? chiBladeId :'), ("` : ''}", ''), ('${relief ? `', '')):
            self.assertIn(a, grade)
            grade = grade.replace(a, b)
        grade += text.split('// Fresh tissue transmits more than a dry, aging margin.\n')[1].split('\n')[0]
        said, worst = change(web_leaves.read(day=day)['leaf']), 0
        for uv, seen in (((0.13, 0.55), (0.2, 0.3, 0.1, 0.9)), ((0.61, 0.34), (0.02, 0.03, 0.01, 0.6)), ((0.9, 0.97), (0.5, 0.6, 0.4, 1.0))):
            have = {'vMapUv': uv, 'sampledDiffuseColor': seen, 'diffuseColor': seen, 'chiMembrane': 1.0, 'chiBladeId': 0.5, 'chiTissue': 1.0, 'chiVeinHeight': 0.0, 'bumpScale': 0.0,
                    'chiCanopyTurn': day['turn'], 'chiCanopyHeat': day['wilt'], 'chiCanopyLife': day['fresh']}
            web = shader_run_1871.Shader(shader_run_1871.bare(grade), 'glsl', {k: len(v) if isinstance(v, tuple) else 1 for k, v in have.items()}, None).run([dict(have)] * 3, ('diffuseColor', 'chiMembrane'))[0]
            out, colour = self.run_ours(said, ('Membrane',), Seen=seen, vMapUv=uv, chiTuft=(-1.0, -1.0), Wide=0.01, Front=1, Membrane=0.0)
            worst = max(worst, *(abs(a - b) for a, b in zip(web['diffuseColor'], colour)), abs(web['chiMembrane'] - out['Membrane']))
        return worst

    def test_a_spray_is_graded_as_on_the_web(self):
        summer = dict.fromkeys(self.DRY, 0.0)
        for day in (summer, self.DRY, {'turn': 0.2, 'wilt': 0.05, 'fresh': 0.6, 'dry': 0.0}):
            self.assertLess(self.spray_apart(day), 1e-4, day)      # the numbers are written with four places
        self.assertGreater(self.spray_apart(summer, lambda s: s.replace('lerp(.46,1.08,exposed)', 'lerp(.56,1.08,exposed)')), 1e-3)
        self.assertGreater(self.spray_apart(self.DRY, lambda s: s.replace(web_leaves.days(self.DRY), web_leaves.days(None))), 0.01)      # 1871 graded as a summer
        self.assertGreater(self.spray_apart(self.DRY, lambda s: s.replace('-.08*chiCanopyTurn', '')), 0.01)

    def test_a_dry_spell_lies_on_the_leaves(self):
        text = web_leaves.SOURCE.read_text()
        block = 'float chiMany' + text.split('float chiMany')[1].split('// In the dated')[0] + '{' + text.split('if (chiCanopyDust>0.) {')[1].split('\n}')[0].replace('(normal*mat3(viewMatrix))', 'normal') + '}'
        x = lambda v: (v[0], v[2], v[1])      # noqa: E731
        said, moved = web_leaves.crown(leaves=self.DRY), 0
        for normal, front, near in (((0.0, 1.0, 0.0), 1, 2.0), ((0.0, 1.0, 0.0), -1, 12.0), ((0.48, 0.6, 0.64), 1, 20.0), ((0.6, -0.8, 0.0), -1, 90.0)):      # no surface is rough where it should be smooth, near or far
            have = {'vViewPosition': (near, 0.0, 0.0), 'normal': normal, 'gl_FrontFacing': front > 0, 'chiCanopyDust': 1.0, 'canopyRain': (0.0,) * 4, 'diffuseColor': (*self.COLOUR, 1.0), 'roughnessFactor': 0.0, 'chiMembrane': 0.8}
            web = shader_run_1871.Shader(shader_run_1871.bare(block), 'glsl', {k: len(v) if isinstance(v, tuple) else 1 for k, v in have.items()}, None).run([dict(have)] * 3, ('diffuseColor', 'roughnessFactor', 'chiMembrane'))[0]
            left, colour = self.run_ours(said['dusty'], ('Left',), Colour=self.COLOUR, Membrane=0.8, N=x(normal), Front=front, Left=0.0)
            rough = self.run_ours(said['gloss'], Membrane=0.8, Near=(near * 100, 0.0, 0.0), N=x(normal), Front=front, Far=0.0)[1][0]
            self.assertLess(max(*(abs(a - b) for a, b in zip(web['diffuseColor'], colour)), abs(web['chiMembrane'] - left['Left']), abs(web['roughnessFactor'] - rough)), 1e-6)
            moved = max(moved, abs(colour[0] - self.COLOUR[0]))
        self.assertGreater(moved, 0.03)
        clean = self.run_ours(web_leaves.crown()['dusty'], ('Left',), Colour=self.COLOUR, Membrane=0.8, N=(0.0, 0.0, 1.0), Front=1, Left=0.0)
        self.assertEqual((clean[0]['Left'], tuple(round(v, 9) for v in clean[1])), (0.8, self.COLOUR))

    def test_the_export_says_how_the_day_left_the_leaves(self):
        whole = {**self.DRY, **dict.fromkeys(web_leaves.NOT_DRAWN, 0.0)}
        self.assertIsNone(web_leaves.day_of({'id': '1871', 'shown': {'date': '1871-10-08'}}))      # an old export: the import says so aloud
        self.assertEqual(web_leaves.day_of({'shown': {'leaves': whole}}), self.DRY)
        with self.assertRaisesRegex(ValueError, 'dry'):
            web_leaves.day_of({'shown': {'leaves': {k: v for k, v in whole.items() if k != 'dry'}}})
        with self.assertRaisesRegex(ValueError, 'snow on the leaves'):
            web_leaves.day_of({'shown': {'leaves': {**whole, 'snow': 0.5}}})
        stamps = [run_tiles.leaves_rule({'shown': {'leaves': {**whole, 'turn': v}}}) for v in (0.763, 0.2)]
        self.assertNotEqual(*stamps)      # another day, another surface

    WOOD = ([-3.0, 0.0, -3.0], [3.0, 9.0, 3.0])      # a tree's own box
    STILL = [0.0, 0.0, 0.0, 1.0]

    def sooner(self, rows, box, corners, distances, k, scale):
        """How many of the pieces, seen from eight sides, leave level k-1 nearer than the web's distance. Worked out as the engine does it, from its own tree."""
        size, d = web_levels.size_of(rows), distances[k]
        seen = [(d * size * scale + half - (rows[i][0] - mid[0]) * math.cos(a) - (rows[i][2] - mid[2]) * math.sin(a)) for pieces, mid, half in web_levels.changing(web_levels.tree(rows, *box, corners[0]), corners[k - 1])
                for i in pieces for a in [math.radians(45 * s) for s in range(8)]]
        return sum(x < d * 0.97 for x in seen) / len(seen), sorted(seen)[len(seen) // 2]

    def test_a_tree_changes_its_detail_where_the_webs_does(self):
        levels, corners = [0, 14, 42, 170, 620], [30000, 9000, 3000, 900, 200]
        for size in (0.6, 1.0, 1.4):      # Unreal: the change falls at the web's distance x size x this, and half a box later
            row = [0.0, 0.0, 0.0, *self.STILL, size, size, size]
            scale = web_levels.scale([row], *self.WOOD, corners, levels)
            half = math.hypot(3, 4.5, 3) * size
            for d in levels[1:4]:
                self.assertGreaterEqual(d * size * scale + half, d * 0.999)      # never poorer than the web's
            self.assertLess(170 * size * scale + half, 170 + half)
        wood = [[x * 13.0, 0.0, z * 13.0, *self.STILL, 1.0, 1.0, 1.0] for x in range(12) for z in range(12)]
        scale = web_levels.scale(wood, *self.WOOD, corners, levels)
        for k, most in ((1, 0.11), (2, 0.11), (3, 0.51)):
            self.assertLessEqual(self.sooner(wood, self.WOOD, corners, levels, k, scale)[0], most, levels[k])
        self.assertEqual(web_levels.scale([[0.0, 0.0, 0.0, *self.STILL, 2.0, 2.0, 2.0]], [-1] * 3, [1] * 3, [500], [0]), 0.5)
        self.assertAlmostEqual(web_levels.WEB_LENS, 16 / 9 / math.tan(math.radians(85.566) / 2), 3)      # the eye of the walk and of the stills

    def test_a_heavy_lamp_is_a_cluster_by_itself(self):
        """141 lamps of 5160 corners down two streets: the change at 70 m came at 20 when a cluster was taken for a sixteenth of them."""
        box, lamps = ([-0.3, 0.0, -0.3], [0.3, 3.4, 0.3]), [[x * 30.0, 0.0, z * 95.0, *self.STILL, 1.0, 1.0, 1.0] for x in range(47) for z in range(3)]
        corners, levels = [5160, 800], [0, 70]
        self.assertTrue(all(len(pieces) == 1 for pieces, *_ in web_levels.changing(web_levels.tree(lamps, *box, corners[0]), corners[0])))
        self.assertGreater(70 * web_levels.scale(lamps, *box, corners, levels) + math.hypot(0.3, 1.7, 0.3), 69.9)
        root = web_levels.tree(lamps, *box, corners[0])      # each lamp stands alone, but a level of it with 60 corners is left by a whole branch at once: under 8192 / 60 pieces the engine opens none
        branch = web_levels.changing(root, 60)
        self.assertTrue(1 < max(len(pieces) for pieces, *_ in branch) < 8192 // 60)
        self.assertEqual(sorted(i for pieces, *_ in branch for i in pieces), list(range(141)))
        light = web_levels.changing(web_levels.tree(lamps, *box, 60), 60)      # the same places with a mesh of 60 corners: 8192 / 60 pieces may stand in a leaf, and a tree of few is cut in sixteen
        self.assertGreater(max(len(pieces) for pieces, *_ in light), 1)
        self.assertEqual(sorted(i for pieces, *_ in light for i in pieces), list(range(141)))

    def test_the_clusters_are_the_engines(self):
        """FClusterBuilder's own numbers, read from the engine where it is installed."""
        source = Path('/Users/Shared/Epic Games/UE_5.8/Engine/Source/Runtime/Engine/Private/HierarchicalInstancedStaticMesh.cpp')
        if not source.is_file():
            self.skipTest('the engine is not on this machine')
        text = source.read_text(errors='replace')
        number = lambda name: int(re.search(re.escape(f'TEXT("{name}")') + r',\s*(\d+)', text)[1])      # noqa: E731
        self.assertEqual([number(f'foliage.{k}') for k in ('MinVertsToSplitNode', 'SplitFactor', 'MinInstancesPerOcclusionQuery', 'MinOcclusionQueriesPerComponent', 'MaxOcclusionQueriesPerComponent')],
                         [web_levels.TOGETHER, web_levels.BRANCHES, web_levels.ASKED, web_levels.ASKED_LEAST, web_levels.BRANCHES])

    def test_the_import_asks_it_for_every_group(self):
        """import_tiles.py's own `instanced`, cut out and run: what it sets on a component is what web_levels says of these places and this mesh."""
        tree = ast.parse((SLICE / 'import_tiles.py').read_text())
        code = ast.Module([n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in ('measured', 'instanced', 'cm', 'error') or isinstance(n, ast.Assign) and ast.unparse(n.targets[0]) == '_measured'], [])
        said, v = {}, lambda x, y, z: types.SimpleNamespace(x=x, y=y, z=z)      # noqa: E731
        comp = mock.MagicMock()
        comp.set_editor_property = lambda k, x: said.update({k: x})
        mesh = types.SimpleNamespace(get_path_name=lambda: '/a', get_bounding_box=lambda: types.SimpleNamespace(min=v(-300, -200, 0), max=v(300, 200, 900)))
        corners = [30000, 9000, 900]
        at = {'unreal': mock.MagicMock(), 'web_levels': web_levels, 'meshes_sys': types.SimpleNamespace(get_number_verts=lambda m, i: corners[i], get_lod_count=lambda m: 3), 'turned': lambda q: mock.MagicMock(),
              'subobjects': mock.MagicMock(add_new_subobject=lambda *a: (mock.MagicMock(), None)), 'result': {'errors': []}}
        at['unreal'].SubobjectDataBlueprintFunctionLibrary.get_associated_object.return_value = comp
        exec(compile(code, 'import_tiles.py', 'exec'), at)
        rows = [[x * 13.0, 0.0, 0.0, *self.STILL, 0.8, 0.8, 0.8] for x in range(9)]
        at['instanced'](mock.MagicMock(), mesh, rows, True, 0, distances=[0, 14, 42])
        self.assertEqual(said['instance_lod_distance_scale'], web_levels.scale(rows, [-3, 0, -2], [3, 9, 2], corners, [0, 14, 42]))
        self.assertEqual(at['result']['errors'], [])
        corners[1] = 0      # a mesh that does not say its corners
        at['_measured'].clear()
        at['instanced'](mock.MagicMock(), mesh, rows, True, 0, distances=[0, 14, 42])
        self.assertTrue(at['result']['errors'])

    def test_another_eye_or_another_cluster_places_the_town_anew(self):
        """web_levels.py whole is in the importer's stamp: its eye and its cluster numbers too."""
        before = run_tiles.importer_digest(True)
        whole = web_levels.__file__
        for old, new in (('math.radians(55)', 'math.radians(50)'), ('LEAF_MAX = 1024', 'LEAF_MAX = 512')):
            with tempfile.TemporaryDirectory() as d:
                here = Path(d) / 'web_slice'
                here.mkdir()
                for f in Path(whole).parent.glob('*.py'):
                    (here / f.name).write_bytes(f.read_bytes())
                (Path(d) / 'Scripts').mkdir()
                (Path(d) / 'Scripts/ground_contact.py').write_bytes((SLICE.parent / 'Scripts/ground_contact.py').read_bytes())
                with mock.patch.object(run_tiles, 'HERE', here):
                    self.assertEqual(run_tiles.importer_digest(True), before)
                    text = (here / 'web_levels.py').read_text()
                    self.assertIn(old, text)
                    (here / 'web_levels.py').write_text(text.replace(old, new))
                    self.assertNotEqual(run_tiles.importer_digest(True), before)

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
