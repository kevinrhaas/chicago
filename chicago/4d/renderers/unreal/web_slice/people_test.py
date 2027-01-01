#!/usr/bin/env python3
"""Draw 1 to 2,000 of the web's people in a small packaged Mac app, and time them (the crowd plan's step 0).

    python3 people_test.py build --engine '/Users/Shared/Epic Games/UE_5.8' --people <join_people.py's folder> --project-dir <new> --archive-dir <new> [--older <Content folder>] [--wrap '<slot> heavy']
    python3 people_test.py stills --app <app> --runs i1,i100 --out <new dir> [--view 90,0,0,1.65,0,0] [--res 1600x900]
    python3 people_test.py time --app <app> --runs i0,i100,i0,i500 --out <file.json>

What a run's name says is in Source/Chicago4D/ChicagoPeopleTest.h. Put an empty run (i0) before and after every other: each
run is held against the two empty ones beside it, so a Mac that warms up during the test does not count as people, and a run
beside an empty one that was itself slow is marked as not quiet: leave it out.
`time` runs the app as it was packaged. The packaged app is sandboxed and can save no picture here, so `stills` uses a copy
signed without the sandbox, the same binary and the same cooked content, and deletes it (walk_slice_app.film does the same).
"""
import argparse
import json
import plistlib
import re
import shutil
import statistics
import subprocess
import os
import sys
from pathlib import Path

from build_slice_app import HERE, NATIVE, NO_CRASH_REPORTS, SOURCE, engine_problem, metal_problem, settings
import walk_slice_app as walker

LEVEL, ROOT = '/Game/People/Maps/PeopleTest', '/Game/People'
QUIET_MS = 12.0     # something else was using the Mac when 1% of an empty level's frames beside a run took longer than this
FREE = ['-ExecCmds=t.MaxFPS 0,r.VSync 0']


def build(a):
    engine, people, project, archive = (x.expanduser().resolve() for x in (a.engine, a.people, a.project_dir, a.archive_dir))
    said = [x for x in (engine_problem(engine), metal_problem()) if x]
    if said or project.exists() and not a.again:
        sys.exit('REFUSED: ' + '; '.join(said or [f'{project} is there already']))
    uproject, logs = project / 'Chicago4D.uproject', project / 'Logs'
    if not project.exists():
        project.mkdir(parents=True)
        shutil.copytree(NATIVE / 'Config', project / 'Config')
        shutil.copy2(NATIVE / 'Chicago4D.uproject', uproject)
        settings(project, LEVEL, 'people test')
        logs.mkdir()
    shutil.rmtree(project / 'Source', ignore_errors=True)
    shutil.copytree(NATIVE / 'Source', project / 'Source')
    older = None
    if a.older:     # import_figures.py's content: its packages name each other, so they keep their folders
        older = '/Game/' + str(a.older[1])
        for d in a.older[1:]:
            if not (project / 'Content' / d).exists():
                (project / 'Content' / d).parent.mkdir(parents=True, exist_ok=True)
                subprocess.run(['cp', '-cR', str(Path(a.older[0]).expanduser() / d), str(project / 'Content' / d)], check=True)
    job = project / 'people-job.json'
    job.write_text(json.dumps({'people': str(people), 'root': ROOT, 'level': LEVEL, 'older': older, 'older_glb': str(a.older_glb), 'sun_deg': a.sun, 'report': str(project / 'people-import.json'),
                               'ground': str(SOURCE / 'assets/textures/cc0_ambientcg/Ground080')}))

    def run(label, cmd):
        print(f'{label}: {logs / label}.log', flush=True)
        with (logs / f'{label}.log').open('w') as out:
            return subprocess.run([*a.wrap, *map(str, cmd)], stdout=out, stderr=subprocess.STDOUT, env=dict(os.environ, PEOPLE_JOB=str(job))).returncode

    batch, editor = engine / 'Engine/Build/BatchFiles', engine / 'Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor'
    if 'editor' in a.steps and run('editor-build', [batch / 'Mac/Build.sh', 'Chicago4DEditor', 'Mac', 'Development', f'-project={uproject}', '-waitmutex']):
        sys.exit('FAILED: the editor module did not build')
    if 'import' in a.steps:
        shutil.rmtree(project / 'Content/People', ignore_errors=True)
        (project / 'people-import.json').unlink(missing_ok=True)
        for turn in range(1, 9):        # import_people.py says why more than once
            run(f'import-{turn}', [editor, uproject, '-run=pythonscript', f'-script={HERE / "import_people.py"}', '-unattended', '-nullrhi', '-nosplash', NO_CRASH_REPORTS])
            if (project / 'people-import.json').is_file():
                break
        got = json.loads((project / 'people-import.json').read_text()) if (project / 'people-import.json').is_file() else {'error': 'the editor wrote no report'}
        if got['error']:
            sys.exit('FAILED, the import: ' + got['error'])
        print(json.dumps(got), flush=True)
    if 'package' in a.steps:
        if run('package', [batch / 'RunUAT.sh', 'BuildCookRun', f'-project={uproject}', '-noP4', '-platform=Mac', '-architecture=arm64', '-clientconfig=Development',
                           '-build', '-cook', '-stage', '-pak', '-package', '-archive', f'-archivedirectory={archive}', '-unattended', '-utf8output',
                           '-WaitForUATMutex', f'-AdditionalCookerOptions={NO_CRASH_REPORTS}']):
            sys.exit('FAILED: the app was not packaged')
        print(next(archive.rglob('*.app')))


def owner():
    said = walker.took_from_owner()
    if said:
        print('CARE: ' + '; '.join(said), flush=True)
    return walker.OWNER


def stills(a):
    out, app = a.out.expanduser().resolve(), a.app.expanduser().resolve()
    out.mkdir(parents=True)
    copy, ent = out / 'stills-copy.app', out / 'stills.entitlements'
    subprocess.run(['cp', '-cR', str(app), str(copy)], check=True)
    ent.write_bytes(plistlib.dumps({'com.apple.security.get-task-allow': True}))
    subprocess.run(['codesign', '-f', '-s', '-', '--entitlements', str(ent), str(copy)], check=True, capture_output=True)
    try:
        code, text = walker.run_app(copy, out / 'stills.log', [f'-PeopleShots={out}', f'-PeopleView={a.view}', f'-PeopleLevels={a.levels}', f'-PeopleSettle={a.settle}',
                                                              f'-userdir={out / "user"}', *FREE, *a.also], 1200, a.res, f'-PeopleRuns={a.runs}')
    finally:
        shutil.rmtree(copy)
        ent.unlink()
        shutil.rmtree(out / 'user', ignore_errors=True)
    places = [walker.fields(l) for l in text.splitlines() if 'CHICAGO_PEOPLE_AT' in l]
    (out / 'places.json').write_text(json.dumps(places))
    print(json.dumps({'exit': code, 'done': 'CHICAGO_PEOPLE_DONE' in text, 'pictures': sorted(p.name for p in out.glob('*.png')), 'owner': owner()}))


def time(a):
    out = a.out.expanduser().resolve()
    code, text = walker.run_app(a.app.expanduser().resolve(), out.with_suffix('.log'), [f'-PeopleView={a.view}', f'-PeopleLevels={a.levels}', f'-PeopleSettle={a.settle}',
                                                                                     f'-PeopleMeasure={a.measure}', *FREE, *a.also], 290, a.res, f'-PeopleRuns={a.runs}')
    rows = [{k: v if k == 'run' else float(v) for k, v in walker.fields(l).items()} for l in text.splitlines() if 'CHICAGO_PEOPLE_RUN' in l]
    for i, r in enumerate(rows):
        beside = [rows[j] for j in (i - 1, i + 1) if 0 <= j < len(rows) and not rows[j]['people']]
        r['quiet'] = all(b['frame99'] < QUIET_MS for b in beside + ([] if r['people'] else [r]))
        if r['people'] and beside:
            r['more'] = {k: round(r[k] - statistics.mean(b[k] for b in beside), 3) for k in r if re.match(r'(frame|gpu|game|render|rhi)\d', k)}
    out.write_text(json.dumps({'exit': code, 'done': 'CHICAGO_PEOPLE_DONE' in text, 'resolution': '%dx%d' % a.res, 'view': a.view, 'levels_m': a.levels, 'also': a.also,
                               'mac': walker.the_mac(), 'owner': owner(), 'runs': rows}, indent=1) + '\n')
    for r in rows:
        m = r.get('more', {})
        print(f"{r['run']:8} {r['people']:5.0f}  frame {r['frame50']:6.2f} {r['frame95']:6.2f} {r['frame99']:6.2f}  gpu {r['gpu50']:6.2f} {r['gpu95']:6.2f} {r['gpu99']:6.2f}  game {r['game50']:5.2f} render {r['render50']:5.2f} rhi {r['rhi50']:5.2f} {'quiet' if r['quiet'] else 'BUSY '}"
              + (f"   more: frame {m['frame50']:+.2f} {m['frame95']:+.2f} {m['frame99']:+.2f} gpu {m['gpu50']:+.2f} {m['gpu95']:+.2f} {m['gpu99']:+.2f}" if m else ''))


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    does = p.add_subparsers(dest='do', required=True)
    b = does.add_parser('build')
    for n in ('engine', 'people', 'project-dir', 'archive-dir'):
        b.add_argument('--' + n, type=Path, required=True)
    b.add_argument('--older', nargs='+', help='a Content folder and the folders in it that hold one figure of import_figures.py (the figure first) and its materials')
    b.add_argument('--older-glb', type=Path, help='that figure as the exporter wrote it, without its morph targets')
    b.add_argument('--again', action='store_true', help='go on with a project that is there')
    b.add_argument('--steps', type=lambda s: s.split(','), default=['editor', 'import', 'package'])
    b.add_argument('--sun', type=float, default=45, help='degrees above the horizon')
    b.add_argument('--wrap', type=lambda s: s.split(), default=[], help='a command to run the slow steps through')
    for n in ('stills', 'time'):
        r = does.add_parser(n)
        r.add_argument('--app', type=Path, required=True)
        r.add_argument('--out', type=Path, required=True)
        r.add_argument('--runs', required=True)
        r.add_argument('--view', default='90,0,0,1.65,0,0')
        r.add_argument('--levels', default='30,60')
        r.add_argument('--settle', type=float, default=4)
        r.add_argument('--measure', type=float, default=8)
        r.add_argument('--res', type=lambda s: tuple(int(x) for x in s.split('x')), default=(1600, 900))
        r.add_argument('--also', action='append', default=[], help='one more argument for the app')
    a = p.parse_args()
    globals()[a.do](a)


if __name__ == '__main__':
    main()
