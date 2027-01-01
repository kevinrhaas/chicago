#!/usr/bin/env python3
"""Package a whole imported year as a walkable Mac app, walk it, and write its receipt (T-4675).

    python3 build_year_app.py --engine '/Users/Shared/Epic Games/UE_5.8' --year 1835 \\
        --tiles-project <what run_tiles.py --project-dir wrote> --project-dir <new> --archive-dir <new>

The native project (Source/, Config/, the walker) with the content run_tiles.py imported: level, tiles, far form and the
packed ground plants and people. Nothing is imported here, and the tiles' project is copied, never written to. Every scene goes the
same way: 1812, 1835, 1871, 1893, 1893_downtown, 1904 and 1933 differ in --year and their route alone.

It refuses before the slow steps when the engine or Xcode is not the one this was validated with, the checkout has
uncommitted changes (--allow-dirty records them), the year was never imported whole, or a file of it is not the one the
importer wrote. It fails when a walk fails: the short one, then each routes/*.year-<year>.txt. The receipt has the
app's size, the size and checksum of its zip, frame times and memory.
"""
import argparse
import json
from pathlib import Path
import shutil
import subprocess
import sys

from build_slice_app import ENGINE_VERSION, HERE, NATIVE, NO_CRASH_REPORTS, engine_problem, metal_problem, settings, sha256, source_state
import run_tiles as rt


def year_problems(project, year, partial=False):
    """What the importer's own ledger says about the year in this project."""
    ledger = project / 'ChicagoTiles' / f'{year}.json'
    if not ledger.is_file():
        return None, [f'{year} was never imported into {project}']
    led = json.loads(ledger.read_text())
    files = {**led['level_files'], **{f: h for u in led['units'].values() for f, h in u['files'].items()}}
    wrong = [f for f, h in files.items() if not (project / f).is_file() or sha256(project / f) != h]
    said = [f'{len(wrong)} files of {year} are not what the importer wrote, first {wrong[0]}'] if wrong else []
    if not partial and 'outer' not in {Path(u).name for u in led['units'] if u.startswith('tiles/')}:
        said.append(f'{year} was imported in part only: it has no outer tile')
    return led, said


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for name in ('engine', 'tiles-project', 'project-dir', 'archive-dir'):
        p.add_argument('--' + name, type=Path, required=True)
    p.add_argument('--year', required=True)
    p.add_argument('--allow-dirty', action='store_true', help='build uncommitted changes and list them in the receipt')
    p.add_argument('--allow-partial', action='store_true', help='build a year that was imported in part, for a test; the receipt says so, and it is never published')
    p.add_argument('--wrap', type=lambda s: s.split(), default=[], help='a command to run the slow steps through')
    p.add_argument('--no-walk', action='store_true', help='package only; the receipt then says it was not walked')
    a = p.parse_args()
    engine, tiles, project, archive = (x.expanduser().resolve() for x in (a.engine, a.tiles_project, a.project_dir, a.archive_dir))
    if project.exists() or archive.exists():
        p.error('Use new project and archive directories; existing work is never overwritten.')
    head, dirty = source_state()
    ledger, refusals = year_problems(tiles, a.year, a.allow_partial)
    refusals += [x for x in (engine_problem(engine), metal_problem()) if x]
    if dirty and not a.allow_dirty:
        refusals.append('commit the source tree first so the build has one revision: ' + ', '.join(dirty[:5]))
    if refusals:
        sys.exit('REFUSED, nothing was built:\n  ' + '\n  '.join(refusals))

    project.mkdir(parents=True)
    for name in ('Source', 'Config'):
        shutil.copytree(NATIVE / name, project / name)
    shutil.copy2(NATIVE / 'Chicago4D.uproject', project / 'Chicago4D.uproject')
    for d in rt.year_dirs(a.year):
        if (tiles / d).is_dir():
            (project / d).parent.mkdir(parents=True, exist_ok=True)
            subprocess.run(['cp', '-cR', str(tiles / d), str(project / d)], check=True)      # an APFS clone: instant
    subprocess.run(['node', str(NATIVE / 'places/build_places.mjs'), '--year', a.year, '--out', str(project / 'Content/ChicagoData')], check=True)
    settings(project, ledger['level'], a.year)

    logs, uproject = project / 'Logs', project / 'Chicago4D.uproject'
    logs.mkdir()

    def run(label, cmd):
        print(f'{label}: {logs / label}.log', flush=True)
        with (logs / f'{label}.log').open('w') as out:
            subprocess.run([*a.wrap, *(str(c) for c in cmd)], stdout=out, stderr=subprocess.STDOUT, check=True)

    batch = engine / 'Engine/Build/BatchFiles'
    run('editor-build', [batch / 'Mac/Build.sh', 'Chicago4DEditor', 'Mac', 'Development', f'-project={uproject}', '-waitmutex'])
    run('package', [batch / 'RunUAT.sh', 'BuildCookRun', f'-project={uproject}', '-noP4', '-platform=Mac', '-architecture=arm64',
                    '-clientconfig=Development', '-build', '-cook', '-stage', '-pak', '-package', '-archive', f'-archivedirectory={archive}',
                    '-unattended', '-utf8output', '-WaitForUATMutex', f'-AdditionalCookerOptions={NO_CRASH_REPORTS}'])
    apps = list(archive.rglob('*.app'))
    if len(apps) != 1:
        sys.exit(f'Expected one packaged app, found {len(apps)}')
    app, zipped = apps[0], archive / f'Chicago-{a.year}.zip'
    run('zip', ['ditto', '-c', '-k', '--sequesterRsrc', '--keepParent', app, zipped])
    result, walks = 'not walked' if a.no_walk else 'PASS', {}
    for route in [] if a.no_walk else sorted((HERE / 'routes').glob(f'*.year-{a.year}.txt')):
        dest = archive / 'walks' / route.stem
        dest.parent.mkdir(exist_ok=True)
        code = subprocess.run([*a.wrap, sys.executable, str(HERE / 'walk_slice_app.py'), '--app', str(app), '--route', str(route), '--out', str(dest)]).returncode
        walks[route.stem] = json.loads((dest / 'walk.json').read_text()) if (dest / 'walk.json').is_file() else {'exit': code}
        result = result if code == 0 else 'FAIL'
    if not a.no_walk and not walks:
        result = f'FAIL: no route routes/*.year-{a.year}.txt'
    receipt = {'year': a.year, **({'in_part_only': sorted(u for u in ledger['units'] if u.startswith('tiles/'))} if a.allow_partial else {}), 'people': ledger['units'].get(rt.life_year.HOLDER, {}).get('people', 0), 'source_commit': head, 'uncommitted': dirty, 'engine': '%d.%d.%d' % ENGINE_VERSION, 'level': ledger['level'],
               'export_payload_digest': ledger['payload_digest'], 'exported_from_commit': ledger['source_commit'], 'app': str(app),
               'app_mb': round(sum(f.stat().st_size for f in app.rglob('*') if f.is_file() and not f.is_symlink()) / 1e6),
               'zip': zipped.name, 'zip_mb': round(zipped.stat().st_size / 1e6), 'zip_sha256': sha256(zipped),
               'binary_sha256': sha256(next((app / 'Contents/MacOS').iterdir())), 'walk_test': result, 'walks': walks}
    (archive / 'year-app-receipt.json').write_text(json.dumps(receipt, indent=2) + '\n')
    print(json.dumps({k: v for k, v in receipt.items() if k != 'walks'}))
    if result.startswith('FAIL'):
        sys.exit('FAILED the walk; the app is kept for inspection and must not be published')


if __name__ == '__main__':
    main()
