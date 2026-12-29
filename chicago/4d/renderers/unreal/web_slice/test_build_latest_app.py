#!/usr/bin/env python3
"""The on-demand build refuses what it must and picks what it should (T-1472, T-3908).

    python3 test_build_latest_app.py            # recorded GitHub answers and temporary trees
    python3 test_build_latest_app.py --live     # also asks GitHub about dev as it stands

testdata/dev_gate_runs.json is what GitHub answered on 2026-12-27 for eighteen real pushes to dev,
trimmed to the fields that are read, with the tip's run as it stood at 04:02Z, still in progress.
"""
import copy
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build_latest_app as L       # noqa: E402
import build_slice_app as S        # noqa: E402
import check_walk_route as C       # noqa: E402
import walk_slice_app as W         # noqa: E402

DATA = json.loads((HERE / 'testdata/dev_gate_runs.json').read_text())
TIP, NEWEST_GREEN = '0ba4175cb2b8ac1278552cc3845e8bef2e23e090', '2504ae11003b3b76db7037499f7155405df5dcb8'
CANCELLED, FAILED = 'e66af903800a0a7f59473e816c8c3c6ebb793e25', '9cd753abe74d825f338542dfcfd35e630135514c'
GREEN = '02aad6e9cfbc15e51bb58d9bd97385cf5a2b76f5'


def answers(data):
    order = [r['head_sha'] for r in data['runs']]     # newest first

    def api(path):
        if path.endswith('/commits/dev'):
            return {'sha': order[0]}
        if '/workflows/' in path:
            m = re.search(r'head_sha=(\w+)', path)
            return {'workflow_runs': [r for r in data['runs'] if not m or r['head_sha'] == m.group(1)]}
        m = re.search(r'/runs/(\d+)/jobs', path)
        if m:
            return {'jobs': data['jobs'].get(m.group(1), [])}
        base, tip = re.search(r'/compare/(\w+)\.\.\.(\w+)', path).groups()
        if base in data.get('off_dev', []):
            return {'status': 'diverged', 'behind_by': 1, 'commits': []}
        if base not in order:
            raise L.Refused('Not Found')
        newer = [data['commits'][s] for s in reversed(order[:order.index(base)])]
        return {'status': 'ahead' if newer else 'identical', 'behind_by': 0, 'commits': newer}
    return api


class Selection(unittest.TestCase):
    def setUp(self):
        self.data = copy.deepcopy(DATA)

    def pick(self, sha=None):
        return L.select(answers(self.data), sha)

    def test_newest_green_push_and_the_pending_tip_it_passed_over(self):
        got = self.pick()
        self.assertEqual(got['sha'], NEWEST_GREEN)
        self.assertEqual([(c['sha'], c['gate']) for c in got['newer']], [(TIP, 'pending (in_progress)')])

    def test_explicit_green_commit_lists_everything_newer(self):
        got = self.pick(GREEN)
        self.assertEqual(got['sha'], GREEN)
        gates = {c['sha']: c['gate'] for c in got['newer']}
        self.assertEqual(gates[CANCELLED], 'cancelled')
        self.assertEqual(gates[TIP], 'pending (in_progress)')

    def refuses(self, sha, why):
        with self.assertRaisesRegex(L.Refused, why):
            self.pick(sha)

    def test_refusals(self):
        self.refuses(TIP, 'pending')
        self.refuses(FAILED, 'failed')
        self.refuses(CANCELLED, 'cancelled')
        self.refuses(GREEN[:12], 'full 40-character')
        self.refuses('0' * 40, 'not a commit GitHub can compare')

    def test_a_commit_without_a_gate_run_is_missing_validation(self):
        self.data['runs'] = [r for r in self.data['runs'] if r['head_sha'] != GREEN] + []
        api = answers(DATA)
        lone = lambda p: {'workflow_runs': []} if f'head_sha={GREEN}' in p else api(p)
        with self.assertRaisesRegex(L.Refused, 'validation is missing'):
            L.select(lone, GREEN)

    def test_a_commit_off_dev_is_refused_even_when_green(self):
        self.data['off_dev'] = [GREEN]
        self.refuses(GREEN, 'is not on dev')

    def test_a_green_run_whose_required_job_did_not_pass_is_not_validation(self):
        run = str(next(r['id'] for r in self.data['runs'] if r['head_sha'] == NEWEST_GREEN))
        for jobs, why in (([], 'missing'), ([{'name': 'gate', 'status': 'completed', 'conclusion': 'skipped'}], 'skipped')):
            self.data['jobs'][run] = jobs
            self.assertNotEqual(self.pick()['sha'], NEWEST_GREEN)
            self.refuses(NEWEST_GREEN, why)

    def test_the_newest_run_of_a_commit_decides(self):
        run = dict(next(r for r in self.data['runs'] if r['head_sha'] == GREEN), id=1, conclusion='failure',
                   created_at='2026-12-27T09:00:00Z')
        self.data['runs'].insert(1, run)
        self.refuses(GREEN, 'failed')

    def test_nothing_green_is_refused(self):
        for r in self.data['runs']:
            r['conclusion'] = 'failure'
            r['status'] = 'completed'
        self.refuses(None, 'none of the last')


class Assets(unittest.TestCase):
    """A small checkout and slice, broken one way at a time."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.src, self.slice = Path(self.tmp.name) / 'src', Path(self.tmp.name) / 'slice'
        (self.src / 'assets/gltf').mkdir(parents=True)
        (self.src / 'data').mkdir()
        (self.src / 'renderers/unreal').mkdir(parents=True)
        self.slice.mkdir()
        self.master = self.src / 'assets/gltf/a.glb'
        self.master.write_bytes(b'one')
        self.record({'a.glb': hashlib.sha256(b'one').hexdigest()})
        (self.slice / 'structures.json').write_text(json.dumps({'structures': [{'id': 'a', 'asset': 'gltf/a.glb'}]}))
        self.ground({'colorG': 0.13, 'lightG': 0.98, 'alpha': 0.86})   # as in the slice of 2026-11-30
        self.git('init', '-q')
        self.first = self.commit('first')
        self.stamp(self.first)

    def ground(self, terrain):
        (self.slice / 'export.json').write_text(json.dumps({'layers': [], 'bake_stats': terrain and {'terrain': terrain}}))

    def record(self, masters):
        (self.src / 'assets/manifest.web.json').write_text(json.dumps({'masters': masters}))

    def stamp(self, sha):
        (self.slice / 'slice-source.json').write_text(json.dumps({'sha': sha}))

    def git(self, *a):
        return subprocess.run(['git', '-C', str(self.src), '-c', 'user.name=t', '-c', 'user.email=t@localhost', *a],
                              check=True, capture_output=True, text=True).stdout.strip()

    def commit(self, m):
        self.git('add', '.')
        self.git('commit', '-qm', m)
        return self.git('rev-parse', 'HEAD')

    def problems(self, head=None):
        return ' | '.join(S.slice_problems(self.slice, self.src, head or self.git('rev-parse', 'HEAD')))

    def test_current(self):
        self.assertEqual(self.problems(), '')

    def test_an_empty_or_unrecorded_ground_picture(self):
        for terrain in ({'colorG': 0, 'lightG': 0.98, 'alpha': 0}, None):     # as in every slice of 2026-12-26
            self.ground(terrain)
            self.assertIn('picture of the ground is empty', self.problems())

    def test_missing_stale_and_unrecorded_masters(self):
        self.master.write_bytes(b'two')
        self.assertIn('not the one its record was made from', self.problems())
        self.record({})
        self.assertIn('cannot be shown current', self.problems())
        self.master.unlink()
        self.assertIn('is not in the checkout', self.problems())

    def test_a_slice_from_another_town_is_refused_but_an_unreal_only_commit_is_not(self):
        (self.src / 'renderers/unreal/walker.cpp').write_text('x')
        (self.src / 'docs/unreal').mkdir(parents=True)
        (self.src / 'docs/unreal/PARITY.md').write_text('x')
        for f in ('tools/check_unreal_ground_contact.py', 'tools/test_unreal_slice.py', 'tools/check.sh',
                  'tools/step_isolation.json', 'changelog.d/T-1.json'):
            (self.src / f).parent.mkdir(exist_ok=True)
            (self.src / f).write_text('x')
        self.commit('unreal only')
        self.assertEqual(self.problems(), '')
        (self.src / 'tools/export_buildings.py').write_text('x')       # any other tool may draw the town
        self.commit('a tool')
        self.assertIn('tools/export_buildings.py', self.problems())
        (self.src / 'data/fence.json').write_text('{}')
        self.commit('the town moved')
        self.assertIn('data/fence.json', self.problems())
        self.stamp('f' * 40)
        self.assertIn('git cannot compare', self.problems())

    def test_import_reports(self):
        def problems(materials=3, textures=2, errors=(), missing=()):
            (self.slice / 'export.json').write_text(json.dumps({'layers': [{'layer': 'terrain', 'materials': 3}]}))
            (self.slice / 'unreal_import.json').write_text(json.dumps({'errors': list(errors), 'layers': [
                {'layer': 'terrain', 'static_meshes': 3, 'materials': materials, 'textures': textures}]}))
            (self.slice / 'unreal_masters.json').write_text(json.dumps({'missing': list(missing)}))
            return ' | '.join(S.import_problems(self.slice))
        self.assertEqual(problems(), '')
        self.assertIn('0 of 3 materials', problems(materials=0))
        self.assertIn('no layer has a texture', problems(textures=0))
        self.assertIn('layer terrain: x', problems(errors=[{'layer': 'terrain', 'error': 'x'}]))
        self.assertIn('building a was not placed', problems(missing=['a']))

    def test_startup_crash(self):
        """A crash before the first log line gets one more try and is recorded; any other crash does not."""
        import walk_slice_app as W
        ok = 'echo "LogTemp: Display: CHICAGO_WALK_TEST_RESULT PASS"'
        for name, body, passed, crashes in (
                ('once', f'[ -e "$0.seen" ] || {{ touch "$0.seen"; kill -SEGV $$; }}; {ok}', True, 1),
                ('always', 'kill -SEGV $$', False, 2),
                ('after a line', 'echo started; kill -SEGV $$', False, 0),
                ('never', ok, True, 0)):
            app = self.slice / name / 'X.app'
            (app / 'Contents/MacOS').mkdir(parents=True)
            exe = app / 'Contents/MacOS/X'
            exe.write_text('#!/bin/bash\n' + body + '\n')
            exe.chmod(0o755)
            W.STARTUP_CRASHES.clear()
            _, text = W.run_app(app, self.slice / name / 'log', [], 20)
            self.assertEqual((W.parse_log(text)['passed'], len(W.STARTUP_CRASHES)), (passed, crashes), name)

    def test_a_run_that_takes_the_mouse_or_the_screen_fails(self):
        """Every unattended run asks for no capture, and is refused when it took either one anyway (2026-12-27)."""
        import walk_slice_app as W
        app = self.slice / 'mouse' / 'X.app'
        (app / 'Contents/MacOS').mkdir(parents=True)
        exe = app / 'Contents/MacOS/X'
        watched = f'echo "LogHAL: Log category {W.MOUSE_WATCHED}."; '
        front, pids = W.front_pid, self.slice / 'mouse' / 'pid'
        for name, body, pid, refused in (('quiet', watched + 'sleep 1', '1', 0), ('mouse', watched + f'echo "[x] {W.MOUSE_TAKEN}"', '1', 1),
                                         ('front', watched + 'sleep 1.2', None, 1), ('cannot tell', 'echo hello', '1', 1),
                                         ('crashed, then quiet', f'[ -e "$0.seen" ] || {{ touch "$0.seen"; kill -SEGV $$; }}; echo "$ARGS"; {watched}', '1', 0)):
            exe.write_text('#!/bin/bash\nARGS="args $*"\n' + ('' if name.startswith('crashed') else 'echo "$ARGS"\n')
                           + 'echo $$ > ' + str(pids) + '\n' + body + '\n')
            exe.chmod(0o755)
            W.OWNER.clear()
            W.STARTUP_CRASHES.clear()
            W.front_pid = lambda: pid or pids.read_text().strip()
            try:
                _, text = W.run_app(app, self.slice / 'mouse' / 'log', [], 20)
            finally:
                W.front_pid = front
            self.assertIn('DefaultViewportMouseCaptureMode=NoCapture', text)
            self.assertIn('-FullStdOutLogOutput', text)
            self.assertEqual(len(W.took_from_owner()), refused, name)
        W.OWNER.clear()
        W.STARTUP_CRASHES.clear()

    def test_no_metal_compiler(self):
        no = lambda *a, **k: subprocess.CompletedProcess(a, 1, '', 'missing Metal Toolchain')
        self.assertIn('missing Metal Toolchain', S.metal_problem(no))


class Walks(unittest.TestCase):
    def test_no_result_is_a_failure(self):
        self.assertFalse(W.parse_log('LogInit: the app died')['passed'])
        self.assertFalse(W.parse_log('LogTemp: Display: CHICAGO_WALK_TEST_RESULT FAIL stuck 3.00 m short of x')['passed'])
        self.assertTrue(W.parse_log('LogTemp: Display: CHICAGO_WALK_TEST_RESULT PASS')['passed'])

    def test_a_long_frame_says_where_it_was(self):
        got = W.parse_log('LogTemp: Display: CHICAGO_WALK_LONG_FRAME ms=62.38 e=1555.75 n=-3210.00 seconds=59.15 walked=166.26 measuring=1')['long_frames']
        self.assertEqual([(f['ms'], f['seconds'], f['to_tile_edge_m']) for f in got], [(62.38, 59.15, 10.0)])
        self.assertEqual(W.parse_log('LogTemp: Display: CHICAGO_WALK_TEST_RESULT PASS')['long_frames'], [])

    def test_an_app_that_shows_another_year_or_no_places_fails(self):
        """2026-12-28: whole-year apps showed 1835 and an empty map, because their levels are named Year1904 and not Slice1904."""
        said = 'x LogTemp: Display: CHICAGO_PLACES level=Year%s scene=%s shown=%s places=%d sources=3 '
        self.assertEqual(W.wrong_year(said % ('1904', '1904', '1904', 12), '1904', True), '')
        self.assertEqual(W.wrong_year(said % ('1893_downtown', '1893_downtown', '1893', 12), '1893_downtown', True), '')
        self.assertIn('shows 1835', W.wrong_year(said % ('1904', '1835', '1835', 0), '1904', True))
        self.assertIn('not of 1893_downtown', W.wrong_year(said % ('1893', '1893', '1893', 12), '1893_downtown', True))
        self.assertIn('no places', W.wrong_year(said % ('1904', '1904', '1904', 0) + 'This build carries no place data', '1904', True))
        self.assertEqual(W.wrong_year(said % ('1904', '1904', '1904', 0), '1904', False), '')
        self.assertIn('no year', W.wrong_year('CHICAGO_PLACES level=Entry scene= shown= places=0 sources=0 none', '1904', True))
        self.assertIn('does not say', W.wrong_year('LogInit: hello', '1904', True))
        for route in (HERE / 'routes').glob('*.txt'):
            self.assertTrue((HERE.parents[2] / 'data/scenes' / f'{W.route_year(route)}.json').is_file(), route.name)

    def test_an_app_starts_with_the_settings_against_the_engines_crash(self):
        """2026-12-28: 1871's app stopped in play in a race of the engine's own. Both settings are in the config of every packaged
        app, whatever its level, no later line takes them back, and a walk with an app that lacks one is a failed walk."""
        with tempfile.TemporaryDirectory() as t:
            shutil.copytree(HERE.parent / 'Config', Path(t) / 'Config')
            S.settings(Path(t), '/Game/WebSlice/1871/Maps/Year1871', '1871')
            text, section, last = (Path(t) / 'Config/DefaultEngine.ini').read_text(), None, {}
            for line in text.splitlines():
                section = line if line.startswith('[') else section
                k, _, v = line.partition('=')
                if k in W.CRASH_SETTINGS:
                    self.assertEqual(section, '[SystemSettings]', k)
                    last[k] = v
            self.assertEqual(last, W.CRASH_SETTINGS)
        said = [f'[x][  0]LogConfig: Set CVar [[{k}:{v}]]' for k, v in W.CRASH_SETTINGS.items()]
        self.assertEqual(W.crash_settings_missing('\n'.join(said)), [])
        self.assertEqual(W.crash_settings_missing(said[0]), ['r.RDG.ParallelExecute'])
        self.assertEqual(W.crash_settings_missing('\n'.join([*said, 'LogConfig: Set CVar [[r.RDG.ParallelExecute:2]]'])), ['r.RDG.ParallelExecute'])
        self.assertEqual(len(W.crash_settings_missing('')), 2)

    def test_a_solid_blade_of_grass_is_told_from_one_that_lets_a_walker_through(self):
        import numpy as np
        ground = np.array([[(-9.0, -9, 0), (9, -9, 0), (0, 9, 0)]])
        blade = np.array([[(-0.001, 0, 0), (0.001, 0, 0), (0, 0.001, 0.03)]])
        a, b = np.array([0, -0.07, 0.08]), np.array([0, 0.28, -0.27])
        behind = C.first_hit(ground, a, b)
        at = C.first_hit(np.concatenate([ground, blade]), a, b)
        self.assertTrue(at < behind - 0.01)
        rays = [('grass', a, b, behind), ('vine', a, b, None)]
        log = 'x CHICAGO_TRACE 0 cm=%.2f on=g\nx CHICAGO_TRACE 1 cm=%.2f on=nothing\n'
        self.assertEqual(C.solid_plants(rays, log % (behind * 100, -1)), [])
        self.assertEqual(len(C.solid_plants(rays, log % (at * 100, -1))), 1)
        self.assertEqual(len(C.solid_plants(rays, log % (behind * 100, 10))), 1)
        self.assertEqual(len(C.solid_plants(rays, 'the app traced nothing')), 2)

    def test_a_route_may_ask_for_a_fixed_frame_rate(self):
        self.assertEqual(C.fixed_fps(HERE / 'routes/lawn_crossing.1904.txt'), 120)
        self.assertIsNone(C.fixed_fps(HERE / 'routes/glessner_door_to_stable.1904.txt'))

    def test_a_gap_between_planks_holds_the_walker_and_a_hole_does_not(self):
        """The 1835 South Branch bridge: planks 3 cm apart, 2.22 m over the water's bed (T-1360)."""
        import numpy as np

        def board(x0, x1, z):
            a, b, c, d = (x0, -1, z), (x1, -1, z), (x1, 1, z), (x0, 1, z)
            return [(a, b, c), (a, c, d)]
        for gap, drop in ((0.03, 0.0), (0.5, 2.22)):
            tri, x = board(-2, 8, -2.22), -1.0
            while x < 6:
                tri += board(x, x + 0.25, 0.0)
                x += 0.25 + gap
            tri = np.array(tri, float)
            _, legs = C.check([('a', 0.1, 0, 0, None), ('b', 5, 0, 0, None)], tri, ['bridge'] * len(tri), start_z=0.0)
            self.assertAlmostEqual(legs[0]['max_step_down_m'], drop, 2)

    def test_every_committed_route_reads_and_keeps_to_its_anchors(self):
        routes = list((HERE / 'routes').glob('*.txt'))
        self.assertTrue(routes)
        for r in routes:
            way = C.read_route(r)
            bad, named = C.anchor_problems(way, HERE.parents[2], r.stem.rsplit('.', 1)[1])
            self.assertEqual(bad, [])
            if r.stem.startswith('glessner_'):       # every place on that walk is one the house's tour anchors
                self.assertGreater(named, 0)
            self.assertEqual(sum(not p.startswith('#') for p in C.inline(r).split(';')), len(way))
            measure = re.search(r'measure:([^;]+)', C.inline(r))     # without one the walker times the whole route
            self.assertTrue({m.strip() for m in (measure.group(1).split('>') if measure else [])} <= {w[0] for w in way})
            if not named:
                continue
            for wrong in ((way[0][1] + 1, way[0][2], 0, way[0][4]), (way[0][1], way[0][2], 0, 12.0)):    # moved; turned
                self.assertEqual(len(C.anchor_problems([(way[0][0], *wrong)] + way[1:], HERE.parents[2], r.stem.rsplit('.', 1)[1])[0]), 1)

    def test_the_checker_stops_at_a_wall_a_drop_and_a_high_step(self):
        import numpy as np

        def quad(x0, x1, y0, y1, z):
            return [[[x0, y0, z], [x1, y0, z], [x1, y1, z]], [[x0, y0, z], [x1, y1, z], [x0, y1, z]]]

        def wall(x, y0, y1, z0, z1):
            return [[[x, y0, z0], [x, y1, z0], [x, y1, z1]], [[x, y0, z0], [x, y1, z1], [x, y0, z1]]]
        way = [('a', 0, 0, 0), ('b', 10, 0, 0)]
        for name, tris, clear in (('open ground', quad(-1, 11, -2, 2, 0), True),
                                  ('a curb', quad(-1, 5, -2, 2, 0) + quad(5, 11, -2, 2, .2) + wall(5, -2, 2, 0, .2), True),
                                  ('a wall', quad(-1, 11, -2, 2, 0) + wall(5, -2, 2, 0, 3), False),
                                  ('a door too narrow', quad(-1, 11, -2, 2, 0) + wall(5, .3, 2, 0, 3) + wall(5, -2, -.3, 0, 3), False),
                                  ('a door wide enough', quad(-1, 11, -2, 2, 0) + wall(5, .5, 2, 0, 3) + wall(5, -2, -.5, 0, 3), True),
                                  ('a high step', quad(-1, 5, -2, 2, 0) + quad(5, 11, -2, 2, .6) + wall(5, -2, 2, 0, .6), False),
                                  ('a hole', quad(-1, 5, -2, 2, 0), False)):
            t = np.array(tris, float)
            ok, legs = C.check(way, t, ['x'] * len(t))
            self.assertEqual(ok, clear, f'{name}: {legs}')


class Live(unittest.TestCase):
    def test_dev_as_it_stands(self):
        got = L.select()
        print('\n  live:', got['sha'], got['gate_url'], len(got['newer']), 'newer')
        self.assertRegex(got['sha'], r'^[0-9a-f]{40}$')
        for sha, why in ((FAILED, 'failed'), (CANCELLED, 'cancelled'), ('0' * 40, 'Not Found')):
            with self.assertRaisesRegex(L.Refused, why):
                L.select(sha=sha)


if __name__ == '__main__':
    if '--live' in sys.argv:
        sys.argv.remove('--live')
    else:
        del Live
    unittest.main()
