#!/usr/bin/env python3
"""Export a web slice, import it into a fresh Unreal project and render the same view.

    python3 run_slice.py --engine '/Users/Shared/Epic Games/UE_5.8' \
        --project-dir ~/Chicago4D/unreal-web-slice --slice-dir <export dir> [--render-only]

The export itself is `node export_web_slice.mjs ... --out <export dir>`; this
script takes its output. The project is blueprint-only (no C++ module, so no
Xcode build step): it exists to look at the web town in the engine, not to ship
a walker. The native app stays `../build_mac.py`.
"""
import argparse
import json
import shutil
import subprocess
from pathlib import Path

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

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--engine', type=Path, required=True)
    p.add_argument('--project-dir', type=Path, required=True)
    p.add_argument('--slice-dir', type=Path, required=True)
    p.add_argument('--map', default=None, help='level path, default /Game/WebSlice/Maps/Slice<year>')
    p.add_argument('--render-only', action='store_true')
    p.add_argument('--import-only', action='store_true')
    p.add_argument('--masters', action='store_true', help='stand the full-detail building masters in place of the web copies')
    p.add_argument('--wait', default='120')
    a = p.parse_args()
    slice_dir = a.slice_dir.resolve()
    year = json.loads((slice_dir / 'export.json').read_text())['year']
    level = a.map or f'/Game/WebSlice/Maps/Slice{year}'
    project = a.project_dir.expanduser().resolve()
    uproject = project / 'ChicagoWebSlice.uproject'
    if not uproject.exists() or 'MovieRenderPipeline' not in uproject.read_text():
        (project / 'Config').mkdir(parents=True, exist_ok=True)
        (project / 'Content').mkdir(exist_ok=True)
        uproject.write_text(json.dumps(UPROJECT, indent=2) + '\n')
        pass
    (project / 'Config').mkdir(parents=True, exist_ok=True)
    (project / 'Config/DefaultEngine.ini').write_text(ENGINE_INI)
    scripts = project / 'Scripts'
    scripts.mkdir(exist_ok=True)
    for f in ('import_web_slice.py', 'import_masters.py', 'import_figures.py', 'materials.py', 'make_shot.py'):
        shutil.copy2(HERE / f, scripts / f)
    editor = a.engine / 'Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor'
    env = dict(__import__('os').environ, SLICE_DIR=str(slice_dir), SLICE_MAP=level,
               SLICE_RES='1600x900',
               CHICAGO_SOURCE=str(HERE.parents[2]))

    def run(label, cmd):
        log = slice_dir / f'unreal-{label}.log'
        print(f'{label}: {log}', flush=True)
        with log.open('w') as out:
            r = subprocess.run([str(c) for c in cmd], env=env, stdout=out, stderr=subprocess.STDOUT)
        print(f'{label}: exit {r.returncode}', flush=True)
        return r.returncode

    write_ground_pbr(slice_dir, year)
    if not a.render_only:
        # The level is regenerated from the slice; a stale map would block new_level().
        umap = project / 'Content' / (level[len('/Game/'):] + '.umap')
        if umap.exists():
            umap.unlink()
        # Likewise the year's imported assets: deleting them inside the editor runs a
        # full garbage collection per folder, which takes far longer than the import.
        shutil.rmtree(project / 'Content/WebSlice' / str(year), ignore_errors=True)
        shutil.rmtree(project / 'Content/WebSlice/Materials', ignore_errors=True)
        run('import', [editor, uproject, '-run=pythonscript', f'-script={scripts / "import_web_slice.py"}',
                       '-unattended', '-nullrhi', '-nosplash'])
        if a.masters:
            run('masters', [editor, uproject, '-run=pythonscript', f'-script={scripts / "import_masters.py"}',
                            '-unattended', '-nullrhi', '-nosplash'])
        if (slice_dir / 'figures.json').exists():
            run('figures', [editor, uproject, '-run=pythonscript', f'-script={scripts / "import_figures.py"}',
                            '-unattended', '-nullrhi', '-nosplash'])
        run('materials', [editor, uproject, '-run=pythonscript', f'-script={scripts / "materials.py"}',
                          '-unattended', '-nullrhi', '-nosplash'])
        rep = json.loads((slice_dir / 'unreal_import.json').read_text())
        print(json.dumps({'layers': len(rep['layers']), 'errors': rep['errors']}, indent=1))
    if a.import_only:
        return
    # Movie Render Queue in -game mode: no editor home screen, and it waits for
    # shaders and texture streaming before the frame it keeps.
    run('shot', [editor, uproject, '-run=pythonscript', f'-script={scripts / "make_shot.py"}',
                 '-unattended', '-nullrhi', '-nosplash'])
    info = json.loads((slice_dir / 'unreal_shot.json').read_text())
    for old in slice_dir.glob('unreal*.png'):
        old.unlink()
    run('render', [editor, uproject, level, '-game', f'-LevelSequence={info["sequence"]}',
                   f'-MoviePipelineConfig={info["config"]}', '-windowed', '-ResX=1600', '-ResY=900',
                   '-RenderOffScreen', '-unattended', '-nosplash', '-NoLoadingScreen', '-log'])
    pngs = sorted(slice_dir.glob('unreal*.png'))
    if pngs and pngs[0].name != 'unreal.png':
        pngs[0].rename(slice_dir / 'unreal.png')
    shot = slice_dir / 'unreal.png'
    print('shot:', shot if shot.exists() else 'MISSING')


if __name__ == '__main__':
    main()
