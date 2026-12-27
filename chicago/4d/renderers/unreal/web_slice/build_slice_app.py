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
The packaged app is then walked with -ChicagoWalkTest. New directories only.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess

HERE = Path(__file__).resolve().parent
NATIVE = HERE.parent


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--engine', type=Path, required=True)
    p.add_argument('--slice-dir', type=Path, required=True)
    p.add_argument('--project-dir', type=Path, required=True)
    p.add_argument('--archive-dir', type=Path, required=True)
    a = p.parse_args()
    slice_dir = a.slice_dir.expanduser().resolve()
    project = a.project_dir.expanduser().resolve()
    archive = a.archive_dir.expanduser().resolve()
    engine = a.engine.expanduser().resolve()
    if project.exists() or archive.exists():
        p.error('Use new project and archive directories; existing work is never overwritten.')
    year = json.loads((slice_dir / 'export.json').read_text())['year']
    level = f'/Game/WebSlice/Maps/Slice{year}'

    project.mkdir(parents=True)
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
    env = dict(os.environ, SLICE_DIR=str(slice_dir), SLICE_MAP=level, CHICAGO_SOURCE=str(HERE.parents[2]),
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
                   '-unattended', '-nullrhi', '-nosplash', run_slice.NO_REPORTS])
    run('package', [uat, 'BuildCookRun', f'-project={uproject}', '-noP4', '-platform=Mac', '-architecture=arm64',
                    '-clientconfig=Development', '-build', '-cook', '-stage', '-pak', '-package', '-archive',
                    f'-archivedirectory={archive}', '-unattended', '-utf8output'])
    apps = list(archive.rglob('*.app'))
    if len(apps) != 1:
        raise RuntimeError(f'Expected one packaged app, found {len(apps)}')
    app = apps[0]
    binary = next((app / 'Contents/MacOS').iterdir())
    walk = archive / 'walk-test.log'
    with walk.open('w') as out:
        subprocess.run([str(binary), '-ChicagoWalkTest', '-RenderOffScreen', '-unattended', '-nosound'],
                       stdout=out, stderr=subprocess.STDOUT, timeout=600)
    result = 'PASS' if 'CHICAGO_WALK_TEST_RESULT PASS' in walk.read_text(errors='replace') else 'FAIL'
    receipt = {'year': year, 'slice': str(slice_dir), 'level': level, 'app': str(app),
               'binary_sha256': hashlib.sha256(binary.read_bytes()).hexdigest(), 'walk_test': result}
    (archive / 'slice-app-receipt.json').write_text(json.dumps(receipt, indent=2) + '\n')
    print(json.dumps(receipt, indent=2))


if __name__ == '__main__':
    main()
