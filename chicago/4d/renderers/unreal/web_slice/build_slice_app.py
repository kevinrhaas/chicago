#!/usr/bin/env python3
"""Package a web slice as a walkable Mac app with the native walker (T-3908).

    python3 build_slice_app.py --engine '/Users/Shared/Epic Games/UE_5.8' \
        --slice-dir ~/Chicago4D/web-slices/1904-spawn \
        --project-dir ~/Chicago4D/slice-app-1904 --archive-dir ~/Chicago4D/slice-app-1904-out

It is ../build_mac.py with the web slice in place of the committed-only import: the
native project (Source/, Config/, the WASD walker and its game mode) is copied into a
new project, the editor module is built, the slice is imported (import_web_slice.py,
import_masters.py, materials.py), and AutomationTool cooks, packages and archives an
Apple Silicon app whose start map is the slice and whose start is the web camera.
New directories only, and the slice is copied into the project: the export is never written to.

It refuses before the slow steps when the engine is not 5.8.2, Xcode has no Metal compiler, the
checkout has uncommitted changes under chicago/4d (--allow-dirty records them instead), the slice
was exported from another commit (slice-source.json, when the slice has one), or a building master
the slice names is not in this checkout. It fails when an import step drops a layer or a building,
and when a walk fails: the short -ChicagoWalkTest, then each routes/*.<year>.txt (walk_slice_app.py).
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys

import check_walk_route
import walk_slice_app

HERE = Path(__file__).resolve().parent
NATIVE = HERE.parent
SOURCE = HERE.parents[2]                 # chicago/4d
ENGINE_VERSION = (5, 8, 2)
# Files under chicago/4d that no part of the web town is drawn from.
DRAWS_NOTHING = ('renderers/unreal/', 'docs/unreal/', 'changelog.d/', 'tools/check_unreal_', 'tools/test_unreal_',
                 'tools/check.sh', 'tools/step_isolation.json')
# A crashed unattended editor otherwise starts a crash reporter that sends logs to Epic and, on this
# Mac, held a whole core for half an hour (2026-12-26).
NO_CRASH_REPORTS = '-ini:EditorSettings:[/Script/UnrealEd.CrashReportsPrivacySettings]:bSendUnattendedBugReports=False'


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for block in iter(lambda: f.read(1 << 22), b''):
            h.update(block)
    return h.hexdigest()


def engine_problem(engine):
    try:
        v = json.loads((engine / 'Engine/Build/Build.version').read_text())
    except (OSError, ValueError) as exc:
        return f'no Unreal engine at {engine}: {exc}'
    got = (v['MajorVersion'], v['MinorVersion'], v['PatchVersion'])
    return None if got == ENGINE_VERSION else f'Unreal {got} found; this was validated with {ENGINE_VERSION}'


def metal_problem(run=subprocess.run):
    """Xcode 27 ships without the shader compiler; a cook without it fails late or caches bad shaders."""
    r = run(['xcrun', 'metal', '--version'], capture_output=True, text=True)
    return None if r.returncode == 0 else 'Xcode has no Metal compiler: ' + (r.stderr or r.stdout).strip()[-200:]


def source_state(source=SOURCE):
    git = lambda *a: subprocess.run(['git', '-C', str(source), *a], capture_output=True, text=True, check=True).stdout
    return git('rev-parse', 'HEAD').strip(), git('status', '--porcelain', '--', '.').splitlines()


def ground_problems(slice_dir):
    """The ground's colour is a picture the exporter bakes. Empty, it cuts the ground away and shows the
    water below, as in every slice exported between 2026-12-17's page and the exporter's warm=0."""
    baked = (json.loads((slice_dir / 'export.json').read_text()).get('bake_stats') or {}).get('terrain')
    if baked and baked.get('alpha') and baked.get('colorG'):
        return []
    return ['the picture of the ground is empty or not recorded (export.json bake_stats): export the slice again']


def slice_problems(slice_dir, source, head):
    """Why this slice and this checkout must not be built together."""
    out = []
    stamp = slice_dir / 'slice-source.json'
    if stamp.exists():
        got = json.loads(stamp.read_text()).get('sha')
        # A commit that touched only the Unreal side since then draws the same town. (Not all of docs/:
        # the Glessner master is unpacked from docs/RESEARCH.)
        if got != head:
            r = subprocess.run(['git', '-C', str(source), 'diff', '--name-only', '--relative', str(got), head, '--', '.'],
                               capture_output=True, text=True)
            moved = [f for f in r.stdout.splitlines() if not f.startswith(DRAWS_NOTHING)]
            if r.returncode or moved:
                out.append(f'the slice was exported from {got}, this checkout is {head}, and '
                           + (f'{len(moved)} files the town is drawn from changed between them, such as {moved[0]}' if moved
                              else 'git cannot compare the two'))
    out += ground_problems(slice_dir)
    # manifest.web.json records the master each web copy was made from; a master that differs is stale.
    masters = json.loads((source / 'assets/manifest.web.json').read_text())['masters']
    for e in json.loads((slice_dir / 'structures.json').read_text())['structures']:
        f = source / 'assets' / e['asset']
        if not f.exists():
            out.append(f"{e['id']}: master {e['asset']} is not in the checkout")
            continue
        want = masters.get(f.name)
        want = want.get('sha256') if isinstance(want, dict) else want
        if not want:
            out.append(f"{e['id']}: no web copy records its master {e['asset']}, so it cannot be shown current")
        elif sha256(f) != want:
            out.append(f"{e['id']}: master {e['asset']} is not the one its record was made from")
    return out


def import_problems(slice_dir):
    """What the import commandlets' own reports say went missing."""
    out = []
    imported = json.loads((slice_dir / 'unreal_import.json').read_text())
    out += [f"layer {e['layer']}: {e['error']}" for e in imported['errors']]
    # Every layer comes in with as many materials as it was exported with, as both 2026-11-30 slices
    # did: an engine whose import pipeline was changed can bring in bare meshes without an error.
    exported = {l['layer']: l.get('materials', 0) for l in json.loads((slice_dir / 'export.json').read_text())['layers']}
    got = {l['layer']: l for l in imported['layers']}
    out += [f"layer {k}: {got.get(k, {}).get('materials', 0)} of {n} materials imported"
            for k, n in exported.items() if got.get(k, {}).get('materials', 0) < n]
    if got and not any(l['textures'] for l in got.values()):
        out.append('no layer has a texture')
    out += [f'building {m} was not placed' for m in json.loads((slice_dir / 'unreal_masters.json').read_text())['missing']]
    return out


def settings(project, level, year):
    """The native project's settings, turned to one level of web tiles or of a web slice."""
    eng = (project / 'Config/DefaultEngine.ini').read_text()
    eng = re.sub(r'GameDefaultMap=.*', f'GameDefaultMap={level}', eng)
    eng = re.sub(r'EditorStartupMap=.*', f'EditorStartupMap={level}', eng)
    # The slice's exposure is in EV100 (import_web_slice.py: 12.5-14.5), which Unreal reads as EV100
    # only with the extended luminance range on; without it the packaged app read the numbers as
    # plain luminance and washed the town out white (owner's 1835 app, 2026-12-01). The render
    # project has it from its template; the native project did not.
    eng += '\n[/Script/Engine.RendererSettings]\nr.DefaultFeature.AutoExposure.ExtendDefaultLuminanceRange=True\n'
    # A preview build shows no engine debug text (the VSM queue warning covered the walker's HUD).
    eng += '\n[/Script/Engine.Engine]\nbEnableOnScreenDebugMessages=False\n'
    eng += '\n[SystemSettings]\nr.MaxAnisotropy=16\nr.Shadow.Virtual.AllowScreenOverflowMessages=0\n'
    # Lumen's stored light, for a sunlit hour (run_slice.py ENGINE_INI): without it noon is clipped and
    # the engine says so in red across the view.
    eng += 'r.EyeAdaptation.CachedLightingPreExposure=8\n'
    (project / 'Config/DefaultEngine.ini').write_text(eng)
    game = (project / 'Config/DefaultGame.ini').read_text()
    game = re.sub(r'ProjectName=.*', f'ProjectName=Chicago {year}', game)
    game = re.sub(r'\+MapsToCook=\(FilePath=".*"\)', f'+MapsToCook=(FilePath="{level}")', game)
    (project / 'Config/DefaultGame.ini').write_text(game)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--engine', type=Path, required=True)
    p.add_argument('--slice-dir', type=Path, required=True)
    p.add_argument('--project-dir', type=Path, required=True)
    p.add_argument('--archive-dir', type=Path, required=True)
    p.add_argument('--allow-dirty', action='store_true', help='build uncommitted changes and list them in the receipt')
    a = p.parse_args()
    export = a.slice_dir.expanduser().resolve()
    project = a.project_dir.expanduser().resolve()
    archive = a.archive_dir.expanduser().resolve()
    engine = a.engine.expanduser().resolve()
    if project.exists() or archive.exists():
        p.error('Use new project and archive directories; existing work is never overwritten.')
    stamp = json.loads((export / 'export.json').read_text())
    year = stamp['year']
    level = f'/Game/WebSlice/Maps/Slice{year}'
    head, dirty = source_state()
    refusals = [x for x in (engine_problem(engine), metal_problem()) if x]
    if dirty and not a.allow_dirty:
        refusals.append('commit the source tree first so the build has one revision: ' + ', '.join(dirty[:5]))
    refusals += slice_problems(export, SOURCE, head)
    if refusals:
        sys.exit('REFUSED, nothing was built:\n  ' + '\n  '.join(refusals))

    project.mkdir(parents=True)
    # An APFS clone: instant, and the import reports land here, not in the export.
    slice_dir = project / 'Slice'
    subprocess.run(['cp', '-cR', str(export), str(slice_dir)], check=True)
    for name in ('Source', 'Config'):
        shutil.copytree(NATIVE / name, project / name)
    shutil.copy2(NATIVE / 'Chicago4D.uproject', project / 'Chicago4D.uproject')
    (project / 'Content').mkdir()
    # The map and place cards read this year file; Chicago4D.Build.cs stages it.
    subprocess.run(['node', str(NATIVE / 'places/build_places.mjs'), '--year', str(year), '--out', str(project / 'Content/ChicagoData')], check=True)
    scripts = project / 'Scripts'
    scripts.mkdir()
    for f in ('import_web_slice.py', 'import_masters.py', 'import_figures.py', 'dress_slice.py',
              'materials.py', 'slice_rules.py', 'gltf_import.py'):
        shutil.copy2(HERE / f, scripts / f)

    settings(project, level, year)

    # write_ground_pbr lives with the render runner; the app reads the same file.
    import run_slice  # noqa: E402  (same directory)
    run_slice.write_ground_pbr(slice_dir, year)
    run_slice.write_surface_pbr(slice_dir)
    import seams  # noqa: E402
    seams.write(slice_dir)

    editor = engine / 'Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor'
    build = engine / 'Engine/Build/BatchFiles/Mac/Build.sh'
    uat = engine / 'Engine/Build/BatchFiles/RunUAT.sh'
    uproject = project / 'Chicago4D.uproject'
    env = dict(os.environ, SLICE_DIR=str(slice_dir), SLICE_MAP=level, CHICAGO_SOURCE=str(SOURCE),
               SLICE_GAME_MODE='/Script/Chicago4D.ChicagoGameMode', SLICE_RES='1600x900')

    def run(label, cmd):
        log = project / 'Scripts' / f'{label}.log'
        print(f'{label}: {log}', flush=True)
        with log.open('w') as out:
            done = subprocess.run([str(c) for c in cmd], env=env, stdout=out, stderr=subprocess.STDOUT)
        # Interchange logs an error (and the commandlet exits 1) when two parts of one figure share
        # a name, though every figure still imports; the step's own line says whether it did.
        if done.returncode and not (label == 'import_figures' and '"failed": 0' in log.read_text(errors='replace')):
            raise subprocess.CalledProcessError(done.returncode, cmd)

    run('editor-build', [build, 'Chicago4DEditor', 'Mac', 'Development', f'-project={uproject}', '-waitmutex'])
    for step in ('import_web_slice', 'import_masters', 'import_figures', 'dress_slice', 'materials'):
        run(step, [editor, uproject, '-run=pythonscript', f'-script={scripts / (step + ".py")}',
                   '-unattended', '-nullrhi', '-nosplash', NO_CRASH_REPORTS])
        if step == 'import_masters':
            lost = import_problems(slice_dir)
            if lost:
                sys.exit('FAILED, the import lost something:\n  ' + '\n  '.join(lost))
    run('package', [uat, 'BuildCookRun', f'-project={uproject}', '-noP4', '-platform=Mac', '-architecture=arm64',
                    '-clientconfig=Development', '-build', '-cook', '-stage', '-pak', '-package', '-archive',
                    f'-archivedirectory={archive}', '-unattended', '-utf8output',
                    '-WaitForUATMutex',    # another packaging run on this Mac: wait for it, do not fail
                    f'-AdditionalCookerOptions={NO_CRASH_REPORTS}'])
    apps = list(archive.rglob('*.app'))
    if len(apps) != 1:
        raise RuntimeError(f'Expected one packaged app, found {len(apps)}')
    app = apps[0]
    binary = next((app / 'Contents/MacOS').iterdir())
    walk = archive / 'walk-test.log'
    rays = check_walk_route.plant_rays(slice_dir, SOURCE)
    walk_slice_app.run_app(app, walk, [check_walk_route.rays_argument(rays)] if rays else [], 600)
    said = walk.read_text(errors='replace')
    solid = check_walk_route.solid_plants(rays, said)
    if solid:
        print('FAIL, plants a walker cannot pass:\n  ' + '\n  '.join(solid), flush=True)
    result = 'PASS' if 'CHICAGO_WALK_TEST_RESULT PASS' in said and not walk_slice_app.took_from_owner() and not solid else 'FAIL'
    walks = {'short': {'result': result, 'owner': walk_slice_app.OWNER, 'startup_crashes': walk_slice_app.STARTUP_CRASHES,
                       'plants': {'lines_traced': len(rays), 'solid': solid}}}
    if result == 'PASS':
        for route in sorted((HERE / 'routes').glob(f'*.{year}.txt')):
            dest = archive / 'walks' / route.stem
            walked = subprocess.run([sys.executable, str(HERE / 'walk_slice_app.py'), '--app', str(app),
                                     '--route', str(route), '--out', str(dest)]).returncode
            timed = json.loads((dest / 'walk.json').read_text())
            walks[route.stem] = {'result': timed['timed']['result'], 'mac': timed['mac'],
                                 'startup_crashes': timed['startup_crashes'], 'owner': timed['owner'],
                                 **{k: timed['timed'].get(k) for k in ('summary', 'frames', 'resolution', 'capped', 'fixed_fps')}}
            if walked or timed['timed']['result'] != 'PASS':
                result = 'FAIL'
    xcode = subprocess.run(['xcodebuild', '-version'], capture_output=True, text=True).stdout.split('\n')
    receipt = {'year': year, 'source_commit': head, 'uncommitted': dirty,
               'engine': '%d.%d.%d' % ENGINE_VERSION, 'xcode': ' '.join(x for x in xcode if x),
               'slice': str(export), 'level': level, 'app': str(app),
               'slice_stamp': {'export_sha256': sha256(export / 'export.json'), 'exporter': stamp.get('exporter_version'),
                               'url': stamp.get('url'), 'slice': stamp['slice'],
                               'source': json.loads((export / 'slice-source.json').read_text())
                               if (export / 'slice-source.json').exists() else 'not recorded by the export'},
               'binary_sha256': sha256(binary), 'walk_test': result, 'walks': walks}
    (archive / 'slice-app-receipt.json').write_text(json.dumps(receipt, indent=2) + '\n')
    print(json.dumps(receipt, indent=2))
    if result != 'PASS':
        sys.exit('FAILED the walk test; the app is kept for inspection and must not be published')


if __name__ == '__main__':
    main()
