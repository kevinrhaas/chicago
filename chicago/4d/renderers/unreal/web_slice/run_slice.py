#!/usr/bin/env python3
"""Export a web slice, import it into a fresh Unreal project and render the same view.

    python3 run_slice.py --engine '/Users/Shared/Epic Games/UE_5.8' \
        --project-dir ~/Chicago4D/unreal-web-slice --slice-dir <export dir> \
        [--masters] [--views <capture_views.mjs dir>/views.json] [--steps shot,render,pairs]

The steps, in order: import, masters (with --masters), figures (if the export has them),
dress (light, exposure, doubled street strips), shot (cameras), materials, render, pairs.
Everything before `materials` needs no shader compiler; materials and render need Apple's
Metal toolchain (`xcodebuild -downloadComponent MetalToolchain`) and are refused without
it, because a pass that cannot compile leaves its failures in the shared shader cache.

The export itself is `node export_web_slice.mjs ... --out <export dir>`; this
script takes its output. The project is blueprint-only (no C++ module, so no
Xcode build step): it exists to look at the web town in the engine, not to ship
a walker. The native app stays `../build_mac.py`.
"""
import argparse
import json
import os
import shutil
import subprocess
from pathlib import Path

import slice_rules

HERE = Path(__file__).resolve().parent

UPROJECT = {
    'FileVersion': 3,
    'EngineAssociation': '5.8',
    'Description': 'Chicago 4D web-slice viewer (imports what the web renderer draws)',
    'Plugins': [{'Name': 'PythonScriptPlugin', 'Enabled': True},
                {'Name': 'MovieRenderPipeline', 'Enabled': True},
                {'Name': 'PixelStreaming', 'Enabled': False}],
}

ENGINE_INI = """[/Script/Engine.RendererSettings]
r.AllowStaticLighting=False
r.DynamicGlobalIlluminationMethod=1
r.ReflectionMethod=1
r.GenerateMeshDistanceFields=True
r.Shadow.Virtual.Enable=1
r.RayTracing=False
r.DefaultFeature.AutoExposure.ExtendDefaultLuminanceRange=True

[/Script/MacTargetPlatform.MacTargetSettings]
-TargetedRHIs=SF_METAL_SM5
+TargetedRHIs=SF_METAL_SM6

[/Script/Engine.Engine]
NearClipPlane=5.0

[SystemSettings]
; ground and walks are seen at grazing angles: full anisotropic filtering
r.MaxAnisotropy=16
r.Streaming.FullyLoadUsedTextures=1
; Lumen's stored light holds EV100 -8 to 12 at the default of 4; a July noon here is 13 to 15
; and was clipped. 8 holds -4 to 16.
r.EyeAdaptation.CachedLightingPreExposure=8
"""


# The ground surfaces Unreal lays on (assets/textures/cc0_ambientcg, CC0 photo-scanned,
# owner-approved 2026-11-30; README there): grass where the web's ground is green, the
# year's bare earth where it is not, and a mown lawn for lawns and parkways.
GROUND_PBR = {
    'grass': 'Grass004',
    'lawn': 'Grass005',
    'earth_early': 'Ground080',   # sandy town ground before 1850
    'earth_late': 'Ground102',    # packed dirt from 1850
}


def write_ground_pbr(slice_dir, year):
    from PIL import Image
    tex = HERE.parents[2] / 'assets' / 'textures' / 'cc0_ambientcg'
    out = {}
    for role, key in (('grass', 'grass'), ('lawn', 'lawn'),
                      ('earth', 'earth_early' if int(year) < 1850 else 'earth_late')):
        name = GROUND_PBR[key]
        d = tex / name
        meta = json.loads((d / 'material.json').read_text())
        img = Image.open(d / f'{name}_basecolor.jpg').convert('RGB').resize((64, 64))
        lin = [((c / 255) / 12.92 if c / 255 <= 0.04045 else (((c / 255) + 0.055) / 1.055) ** 2.4) for px in img.getdata() for c in px]
        mean = [sum(lin[i::3]) / (len(lin) / 3) for i in range(3)]
        out[role] = {'id': name, 'span_m': meta['span_m'], 'mean_linear': mean,
                     'basecolor': str(d / f'{name}_basecolor.jpg'), 'normal': str(d / f'{name}_normal_dx.jpg'),
                     'orm': str(d / f'{name}_orm.jpg')}
    (slice_dir / 'ground_pbr.json').write_text(json.dumps(out, indent=2))


def linear(img):
    """Linear RGB values of a picture, 64 px square: enough for its mean."""
    px = img.convert('RGB').resize((64, 64)).getdata()
    return [tuple(c / 255 / 12.92 if c / 255 <= 0.04045 else ((c / 255 + 0.055) / 1.055) ** 2.4 for c in p) for p in px]


def surface_spec(folder):
    """One committed set as materials.py wants it: its files, true size and means."""
    from PIL import Image
    name = folder.name
    meta = json.loads((folder / 'material.json').read_text())

    def find(*suffixes):
        for s in suffixes:
            hit = [folder / f'{name}_{s}{ext}' for ext in ('.png', '.jpg') if (folder / f'{name}_{s}{ext}').exists()]
            if hit:
                return hit[0], s
        raise FileNotFoundError(f'{folder} has none of {suffixes}')

    colour, _ = find('basecolor')
    normal, kind = find('normal_dx', 'normal_gl')
    orm, _ = find('orm')
    lin = linear(Image.open(colour))
    rough = list(Image.open(orm).convert('RGB').resize((64, 64)).getdata())
    span = meta.get('tile_m') or [meta['span_m'], meta['span_m']]
    return {'id': name, 'span_m': span, 'basecolor': str(colour), 'normal': str(normal),
            'normal_kind': 'normal_gl' if kind == 'normal_gl' else 'normal', 'orm': str(orm),
            'mean_luminance': sum(0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2] for p in lin) / len(lin),
            'mean_roughness': sum(p[1] for p in rough) / len(rough) / 255}


def write_surface_pbr(slice_dir):
    """The detail sets of slice_rules.DETAIL_SETS (all in assets/textures, licences in assets/LICENSES.md)."""
    tex = HERE.parents[2] / 'assets' / 'textures'
    out = {role: surface_spec(tex / rel) for role, rel in slice_rules.DETAIL_SETS.items()}
    (slice_dir / 'surface_pbr.json').write_text(json.dumps(out, indent=2))


# A -game run on macOS can take the pointer of whoever is at the Mac, -RenderOffScreen or not.
NO_MOUSE = ('-ini:Input:[/Script/Engine.InputSettings]:DefaultViewportMouseCaptureMode=NoCapture,'
            '[/Script/Engine.InputSettings]:DefaultViewportMouseLockMode=DoNotLock,'
            '[/Script/Engine.InputSettings]:bCaptureMouseOnLaunch=False')
# Without this a run that crashes unattended leaves a CrashReportClient holding a core, and
# sends its log to Epic.
NO_REPORTS = ('-ini:EditorSettings:[/Script/UnrealEd.CrashReportsPrivacySettings]:'
              'bSendUnattendedBugReports=False')
STEPS = ('import', 'masters', 'figures', 'dress', 'shot', 'materials', 'render', 'pairs')
NEEDS_METAL = {'materials', 'render'}
SCRIPTS = {'import': 'import_web_slice.py', 'masters': 'import_masters.py', 'figures': 'import_figures.py',
           'dress': 'dress_slice.py', 'shot': 'make_shot.py', 'materials': 'materials.py'}
# What each script writes as its last act. An exit code does not say: Interchange can make a
# commandlet exit 1 on a warning, and a script that threw can still exit 0.
RECEIPT = {'import': 'unreal_import.json', 'masters': 'unreal_masters.json', 'figures': 'unreal_figures.json',
           'dress': 'unreal_dress.json', 'shot': 'unreal_shots.json', 'materials': 'unreal_materials.json'}


def metal_ready():
    return subprocess.run(['xcrun', 'metal', '--version'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--engine', type=Path, required=True)
    p.add_argument('--project-dir', type=Path, required=True)
    p.add_argument('--slice-dir', type=Path, required=True)
    p.add_argument('--map', default=None, help='level path, default /Game/WebSlice/Maps/Slice<year>')
    p.add_argument('--steps', default=None, help='comma-separated subset of: ' + ', '.join(STEPS))
    p.add_argument('--render-only', action='store_true', help='the same as --steps shot,render,pairs')
    p.add_argument('--import-only', action='store_true', help='every step before shot, and materials')
    p.add_argument('--masters', action='store_true', help='stand the full-detail building masters in place of the web copies')
    p.add_argument('--views', type=Path, help='views.json from capture_views.mjs: render each of its cameras')
    p.add_argument('--nanite', choices=('masters', 'all', 'off'), default='masters')
    p.add_argument('--ev-offset', default='0', help='stops added to the exposure of the hour')
    a = p.parse_args()
    if a.steps:
        steps = a.steps.split(',')
        if set(steps) - set(STEPS):
            p.error('unknown step: ' + ', '.join(sorted(set(steps) - set(STEPS))))
    elif a.render_only:
        steps = ['shot', 'render', 'pairs']
    elif a.import_only:
        steps = ['import', 'masters', 'figures', 'dress', 'materials']
    else:
        steps = list(STEPS)
    slice_dir = a.slice_dir.expanduser().resolve()
    if not a.masters and not a.steps:
        steps = [s for s in steps if s != 'masters']
    if not (slice_dir / 'figures.json').exists():
        steps = [s for s in steps if s != 'figures']
    if NEEDS_METAL & set(steps) and not metal_ready():
        p.error('`xcrun metal` does not run, so ' + ' and '.join(s for s in steps if s in NEEDS_METAL)
                + ' would fail and cache the failures. Install the Metal toolchain, or name --steps without them.')
    year = json.loads((slice_dir / 'export.json').read_text())['year']
    level = a.map or f'/Game/WebSlice/Maps/Slice{year}'
    project = a.project_dir.expanduser().resolve()
    uproject = project / 'ChicagoWebSlice.uproject'
    (project / 'Config').mkdir(parents=True, exist_ok=True)
    (project / 'Content').mkdir(exist_ok=True)
    if not uproject.exists() or 'MovieRenderPipeline' not in uproject.read_text():
        uproject.write_text(json.dumps(UPROJECT, indent=2) + '\n')
    (project / 'Config/DefaultEngine.ini').write_text(ENGINE_INI)
    scripts = project / 'Scripts'
    scripts.mkdir(exist_ok=True)
    for f in [*SCRIPTS.values(), 'slice_rules.py', 'gltf_import.py']:
        shutil.copy2(HERE / f, scripts / f)
    editor = a.engine / 'Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor'
    env = dict(os.environ, SLICE_DIR=str(slice_dir), SLICE_MAP=level, SLICE_RES='1600x900',
               SLICE_QUALITY='shot', SLICE_NANITE=a.nanite, SLICE_EV_OFFSET=a.ev_offset,
               CHICAGO_SOURCE=str(HERE.parents[2]))
    if a.views:
        env['SLICE_VIEWS'] = str(a.views.expanduser().resolve())

    def run(label, cmd, receipt=None):
        log = slice_dir / f'unreal-{label}.log'
        if receipt:
            receipt.unlink(missing_ok=True)
        print(f'{label}: {log}', flush=True)
        with log.open('w') as out:
            r = subprocess.run([str(c) for c in cmd], env=env, stdout=out, stderr=subprocess.STDOUT)
        print(f'{label}: exit {r.returncode}', flush=True)
        if receipt and not receipt.exists():
            raise SystemExit(f'{label} did not finish; see {log}')

    def commandlet(step):
        run(step, [editor, uproject, '-run=pythonscript', f'-script={scripts / SCRIPTS[step]}',
                   '-unattended', '-nullrhi', '-nosplash', NO_REPORTS], slice_dir / RECEIPT[step])

    write_ground_pbr(slice_dir, year)
    write_surface_pbr(slice_dir)
    if 'import' in steps:
        baked = (json.loads((slice_dir / 'export.json').read_text()).get('bake_stats') or {}).get('terrain')
        if baked and not baked['alpha']:
            raise SystemExit(f'{slice_dir}: the ground was baked empty (terrain alpha 0), so water would '
                             'show in its place; export the slice again')
        import seams  # needs numpy
        print('doubled street strips:', len(seams.write(slice_dir)))
        # The level is regenerated from the slice; a stale map would block new_level().
        umap = project / 'Content' / (level[len('/Game/'):] + '.umap')
        if umap.exists():
            umap.unlink()
        # Likewise the year's imported assets: deleting them inside the editor runs a
        # full garbage collection per folder, which takes far longer than the import.
        shutil.rmtree(project / 'Content/WebSlice' / str(year), ignore_errors=True)
    if 'materials' in steps:
        shutil.rmtree(project / 'Content/WebSlice/Materials', ignore_errors=True)
    for step in ('import', 'masters', 'figures', 'dress', 'shot', 'materials'):
        if step in steps:
            commandlet(step)
    if 'import' in steps:
        rep = json.loads((slice_dir / 'unreal_import.json').read_text())
        print(json.dumps({'layers': len(rep['layers']), 'errors': rep['errors']}, indent=1))
    missing = []
    if 'render' in steps:
        # Movie Render Queue in -game mode: no editor home screen, and it waits for
        # shaders and texture streaming before the frame it keeps.
        for s in json.loads((slice_dir / 'unreal_shots.json').read_text()):
            out = Path(s['directory'])
            for old in out.glob('unreal*.png'):
                old.unlink()
            run('render-' + s['view'],
                [editor, uproject, level, '-game', f'-LevelSequence={s["sequence"]}',
                 f'-MoviePipelineConfig={s["config"]}', '-windowed', '-ResX=1600', '-ResY=900',
                 '-RenderOffScreen', '-unattended', '-nosound', '-nosplash', '-NoLoadingScreen', '-log', NO_REPORTS,
                 NO_MOUSE])
            pngs = sorted(out.glob('unreal*.png'))
            if pngs and pngs[0].name != 'unreal.png':
                pngs[0].rename(out / 'unreal.png')
            if pngs:
                print('shot:', out / 'unreal.png')
            else:
                missing.append(s['view'])
    if missing:
        raise SystemExit('No picture from: ' + ', '.join(missing))
    if 'pairs' in steps and a.views:
        import compose_pair
        written, lacking = compose_pair.compose_views(a.views.expanduser().resolve().parent)
        print('\n'.join(str(w) for w in written))
        if lacking:
            raise SystemExit('No Unreal picture for: ' + ', '.join(lacking))


if __name__ == '__main__':
    main()
