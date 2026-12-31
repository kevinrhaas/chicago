#!/usr/bin/env python3
"""Build, test and package the latest validated dev snapshot as a Mac app, on demand (T-1472).

    python3 build_latest_app.py --root ~/Chicago4D/releases/slices --version 0.2.0     # newest green dev push
    python3 build_latest_app.py --root ... --version 0.2.0 --sha <40-hex commit>       # that commit, if green
    python3 build_latest_app.py --select-only                                          # say what it would build
    python3 build_latest_app.py --root ... --stop-after export                         # no Unreal, no Metal

One commit goes in and everything comes from it: a detached worktree at the full SHA, the site
published from that worktree, the slice exported from that site, the masters in that worktree and
that worktree's own build_slice_app.py. Out come <root>/<time>-<year>-<sha>/ with the app, the ZIP,
SHA256SUMS.txt, build-receipt.json, release-notes.md and every step's log.

What it picks: the newest push to dev whose required `gate` job succeeded. Newer commits are listed
with the reason each was passed over. An explicit --sha must be a full commit on dev whose newest
gate run succeeded. A missing, pending, cancelled or failed gate is refused; nothing is guessed.

What it never does: publish (the last step is publish_preview.mjs without --apply, which only says
what it would upload), touch your checkout, overwrite an earlier build, or take the keyboard.
<root>/latest-tested.json moves only when every step and every walk passed, and keeps the build it
replaced; a failed build leaves it alone and says where it stopped in failed.json.
"""
import argparse
import datetime
import functools
import http.server
import json
import os
from pathlib import Path
import re
import shlex
import shutil
import subprocess
import sys
import threading

import build_slice_app
from build_slice_app import sha256

HERE = Path(__file__).resolve().parent
REPO = 'kevinrhaas/chicago'
BRANCH = 'dev'
WORKFLOW = 'chicago-4d-check.yml'
GATE_JOB = 'gate'
STAGES = ('source', 'site', 'export', 'route', 'build', 'package', 'publish-dry-run')
# What each year's export is asked for. 1904: the elms round the Glessner House in full (README.md).
SLICES = {'1904': {'half': 200, 'tree-near': 150}, '1835': {'half': 200}}
FREE_GB = 60


class Refused(Exception):
    """The input is not one this may build."""


class Failed(Exception):
    """A step ran and did not succeed."""


# --- which commit -------------------------------------------------------------------------------

def github(path):
    r = subprocess.run(['gh', 'api', path], capture_output=True, text=True)
    if r.returncode:
        raise Refused(f'GitHub did not answer {path}: {r.stderr.strip()[-300:]}')
    return json.loads(r.stdout)


def gate_state(run, api):
    """'success', or why this run does not validate its commit."""
    if run['status'] != 'completed':
        return f"pending ({run['status']})"
    if run['conclusion'] != 'success':
        return {'failure': 'failed'}.get(run['conclusion'], run['conclusion'] or 'no conclusion')
    # A run can be green with its required job skipped; the job is what the branch requires.
    jobs = [j for j in api(f"repos/{REPO}/actions/runs/{run['id']}/jobs?per_page=100")['jobs'] if j['name'] == GATE_JOB]
    if len(jobs) != 1:
        return f'missing (the run has no `{GATE_JOB}` job)'
    return 'success' if jobs[0]['conclusion'] == 'success' else f"`{GATE_JOB}` job {jobs[0]['conclusion'] or jobs[0]['status']}"


def dev_runs(api, extra=''):
    runs = api(f'repos/{REPO}/actions/workflows/{WORKFLOW}/runs?branch={BRANCH}&event=push&per_page=100{extra}')['workflow_runs']
    runs = [r for r in runs if r['event'] == 'push' and r['head_branch'] == BRANCH]
    return sorted(runs, key=lambda r: r['created_at'], reverse=True)


def select(api=github, sha=None):
    """The commit to build. -> {sha, tip, gate_run, gate_url, newer: [{sha, title, gate}]}"""
    tip = api(f'repos/{REPO}/commits/{BRANCH}')['sha']
    states = {}

    def state(run):
        if run['id'] not in states:
            states[run['id']] = gate_state(run, api)
        return states[run['id']]

    if sha is not None:
        if not re.fullmatch(r'[0-9a-f]{40}', sha):
            raise Refused(f'--sha wants the full 40-character commit, not {sha!r}')
        runs = [r for r in dev_runs(api, f'&head_sha={sha}') if r['head_sha'] == sha]
        between = compare(api, sha, tip)
        if not runs:
            raise Refused(f'{sha} has no gate run from a push to {BRANCH}: validation is missing')
        if state(runs[0]) != 'success':
            raise Refused(f"{sha} is not validated: its gate is {state(runs[0])} ({runs[0]['html_url']})")
        chosen, everyone = runs[0], dev_runs(api)
    else:
        everyone = dev_runs(api)
        chosen = next((r for r in everyone if state(r) == 'success'), None)
        if chosen is None:
            raise Refused(f'none of the last {len(everyone)} pushes to {BRANCH} has a successful gate')
        between = compare(api, chosen['head_sha'], tip)
    newest = {}
    for r in everyone:
        newest.setdefault(r['head_sha'], r)
    newer = [{'sha': c['sha'], 'title': c['commit']['message'].split('\n')[0],
              'gate': state(newest[c['sha']]) if c['sha'] in newest else 'no gate run of its own'}
             for c in reversed(between)]
    return {'sha': chosen['head_sha'], 'tip': tip, 'gate_run': chosen['id'], 'gate_url': chosen['html_url'],
            'chosen_by': 'explicit --sha' if sha else f'newest {BRANCH} push whose gate succeeded', 'newer': newer}


def compare(api, sha, tip):
    """The commits after sha on dev; refuses a commit that is not on dev."""
    try:
        c = api(f'repos/{REPO}/compare/{sha}...{tip}')
    except Refused as exc:
        raise Refused(f'{sha} is not a commit GitHub can compare with {BRANCH}: {exc}')
    if c['status'] not in ('ahead', 'identical') or c['behind_by']:
        raise Refused(f"{sha} is not on {BRANCH} (compared with the tip it is {c['status']})")
    return c['commits']


# --- the steps ----------------------------------------------------------------------------------

class Build:
    def __init__(self, a, chosen):
        self.a, self.chosen, self.sha = a, chosen, chosen['sha']
        now = datetime.datetime.now(datetime.timezone.utc)
        root = a.root.expanduser().resolve()
        self.root = root
        tail = f'{a.year}-{self.sha[:12]}'
        self.attempt = 1 + sum(1 for d in root.glob(f'*-{tail}') if d.is_dir()) if root.exists() else 1
        self.id = f"{now.strftime('%Y%m%dT%H%M%SZ')}-{tail}"
        self.dir = root / self.id
        self.dir.mkdir(parents=True)      # never an existing one
        (self.dir / 'logs').mkdir()
        self.tree = self.dir / 'source'
        self.code = self.tree / 'chicago/4d'
        self.slice = self.dir / 'slice'
        self.tools = self.code / 'renderers/unreal/web_slice'
        self.receipt = {'build_id': self.id, 'attempt_at_this_commit': self.attempt, 'started': now.isoformat(timespec='seconds'),
                        'year': a.year, 'version': a.version, 'source': chosen, 'steps': {}, 'not_tested': []}

    def run(self, label, cmd, cwd=None, heavy=False):
        cmd = [str(c) for c in cmd]
        if heavy and self.a.heavy_prefix:
            cmd = shlex.split(self.a.heavy_prefix) + cmd
        log = self.dir / 'logs' / f'{label}.log'
        print(f'  {label}: {log}', flush=True)
        with log.open('w') as out:
            # The engine's editor reads UE-CmdLineArgs, so this holds for an older commit's builder too.
            code = subprocess.run(cmd, cwd=str(cwd or self.code), stdout=out, stderr=subprocess.STDOUT,
                                  env={**os.environ, 'UE-CmdLineArgs': build_slice_app.NO_CRASH_REPORTS}).returncode
        if code:
            tail = '\n    '.join(log.read_text(errors='replace').strip().splitlines()[-6:])
            raise Failed(f'{label} exited {code}; {log}\n    {tail}')
        return log.read_text(errors='replace')

    def git(self, *args, where=None):
        r = subprocess.run(['git', '-C', str(where or self.a.repo), *args], capture_output=True, text=True)
        if r.returncode:
            raise Failed(f"git {' '.join(args)}: {r.stderr.strip()[-300:]}")
        return r.stdout.strip()

    def source(self):
        if subprocess.run(['git', '-C', str(self.a.repo), 'cat-file', '-e', self.sha + '^{commit}'], capture_output=True).returncode:
            self.run('fetch', ['git', '-C', self.a.repo, 'fetch', '--no-tags', '--depth=1', 'origin', self.sha], cwd=self.dir)
        # A worktree of its own: no checkout anyone is using is switched, reset or cleaned.
        self.run('worktree', ['git', '-C', self.a.repo, 'worktree', 'add', '--detach', '--no-checkout', self.tree, self.sha], cwd=self.dir)
        # The whole commit, as CI checks it out, even from a sparse clone; the setting is this worktree's own.
        if self.git('config', '--default', 'false', '--get', 'core.sparseCheckout', where=self.tree) == 'true':
            self.run('whole-tree', ['git', '-C', self.tree, 'sparse-checkout', 'disable'], cwd=self.dir)
        self.run('checkout', ['git', '-C', self.tree, 'reset', '--hard', self.sha], cwd=self.dir)
        if self.git('rev-parse', 'HEAD', where=self.tree) != self.sha:
            raise Failed('the worktree is not at the chosen commit')
        # The Glessner House master is too large to commit whole: it is unpacked and hash-checked here.
        self.run('materialize', [sys.executable, 'tools/recover_glessner_v4.py', '--materialize'])
        self.run('materialized-check', [sys.executable, 'tools/recover_glessner_v4.py', '--check'])
        self.clean('after unpacking')
        self.receipt['scene_date'] = json.loads((self.code / f'data/scenes/{self.a.year}.json').read_text()).get('target_date')

    def clean(self, when):
        dirty = self.git('status', '--porcelain', where=self.tree)
        if dirty:
            raise Failed(f'the pinned source changed {when}:\n    ' + '\n    '.join(dirty.splitlines()[:10]))

    def site(self):
        self.run('publish-site', ['bash', 'tools/publish.sh'])
        self.clean('while the site was published')

    def export(self):
        site = self.tree / 'site'
        handler = functools.partial(QuietHandler, directory=str(site))
        server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = f'http://127.0.0.1:{server.server_address[1]}/4d/walk/'
        try:
            cmd = ['node', self.tools / 'export_web_slice.mjs', '--year', self.a.year,
                   *(x for k, v in SLICES[self.a.year].items() for x in (f'--{k}', v)), '--out', self.slice, '--url', url]
            if self.a.playwright:
                cmd += ['--playwright', self.a.playwright.expanduser().resolve()]
            self.run('export', cmd, heavy=True)
        finally:
            server.shutdown()
        for need in ('export.json', 'structures.json', 'terrain.glb'):
            if not (self.slice / need).exists():
                raise Failed(f'the export wrote no {need}')
        for problem in build_slice_app.ground_problems(self.slice):
            raise Failed(problem)
        (self.slice / 'slice-source.json').write_text(json.dumps(
            {'sha': self.sha, 'gate_url': self.chosen['gate_url'], 'site': 'published from this commit by tools/publish.sh'}, indent=2) + '\n')
        stamp = json.loads((self.slice / 'export.json').read_text())
        self.receipt['slice'] = {
            'export_sha256': sha256(self.slice / 'export.json'), 'exporter': stamp.get('exporter_version'), 'slice': stamp['slice'],
            'coverage': [{'layer': l['layer'], 'triangles': l['triangles']} for l in stamp['layers']],
            'not_carried': stamp.get('unsupported'),
            'files': {f.name: sha256(f) for f in sorted(self.slice.glob('*.glb'))}}
        gone = [e['asset'] for e in json.loads((self.slice / 'structures.json').read_text())['structures']
                if not (self.code / 'assets' / e['asset']).exists()]
        if gone:
            raise Failed('the slice names masters this commit does not have: ' + ', '.join(gone[:5]))

    def route(self):
        checker = self.tools / 'check_walk_route.py'
        routes = sorted((self.tools / 'routes').glob(f'*.{self.a.year}.txt'))
        if not checker.exists() or not routes:
            self.receipt['not_tested'].append(f'no named walk route for {self.a.year} at this commit: only the short spawn walk is run')
            return
        for r in routes:
            self.run(f'route-{r.stem}', [sys.executable, checker, '--slice-dir', self.slice, '--source', self.code, '--route', r,
                                         '--json', self.dir / 'logs' / f'route-{r.stem}.json'])

    def build(self):
        self.archive = self.dir / 'package'
        self.run('build', [sys.executable, self.tools / 'build_slice_app.py', '--engine', self.a.engine, '--slice-dir', self.slice,
                           '--project-dir', self.dir / 'project', '--archive-dir', self.archive], heavy=True)
        made = json.loads((self.archive / 'slice-app-receipt.json').read_text())
        self.receipt['app'] = made
        # Not taken from the exit code alone: older commits' builders exit 0 on a failed walk or a lost building.
        if made.get('walk_test') != 'PASS':
            raise Failed('the packaged walk test did not pass')
        for d in (self.dir / 'project/Slice', self.slice):
            if (d / 'unreal_masters.json').exists():
                lost = build_slice_app.import_problems(d)
                if lost:
                    raise Failed('the import lost something: ' + '; '.join(lost[:5]))
                break
        else:
            raise Failed('the build left no import report')
        self.app = Path(made['app'])

    def package(self):
        self.run('codesign', ['codesign', '--verify', '--deep', '--strict', self.app])
        name = f"Chicago{self.a.year}-Mac-{self.sha}.zip"
        self.zip = self.dir / name
        self.run('zip', ['ditto', '-c', '-k', '--sequesterRsrc', '--keepParent', self.app, self.zip])
        digest = sha256(self.zip)
        (self.dir / 'SHA256SUMS.txt').write_text(f'{digest}  {name}\n')
        # The ZIP is proved by opening it again, not by having been written.
        self.run('checksum', ['shasum', '-a', '256', '-c', 'SHA256SUMS.txt'], cwd=self.dir)
        opened = self.dir / 'extraction-check'
        self.run('extract', ['ditto', '-x', '-k', self.zip, opened])
        self.run('extracted-codesign', ['codesign', '--verify', '--deep', '--strict', opened / self.app.name])
        binary = next((opened / self.app.name / 'Contents/MacOS').iterdir())
        if sha256(binary) != self.receipt['app']['binary_sha256']:
            raise Failed('the app in the ZIP is not the app that was tested')
        shutil.rmtree(opened)
        self.receipt['zip'] = {'file': name, 'bytes': self.zip.stat().st_size, 'sha256': digest}
        self.receipt['signing'] = 'ad hoc on this Mac; not Developer ID signed, not notarized: macOS may refuse a download'

    def publish_dry_run(self):
        tool = self.code / 'tools/publish_preview.mjs'
        said = self.run('publish-dry-run', ['node', tool, '--platform', 'mac', '--version', self.a.version,
                                            '--zip', self.zip, '--zip-sha256', self.receipt['zip']['sha256'],
                                            '--year', str(self.a.year), '--sha', self.sha, '--notes', f'{self.a.year} slice, dev {self.sha[:12]}'])
        if 'would upload' not in said:
            raise Failed('the publish step did not answer as a dry run')
        self.receipt['publish'] = {'done': False, 'dry_run': said.strip().splitlines()[-1]}

    def finish(self):
        self.receipt['not_tested'] += ['visual review of changed layers beside the web app at this commit: a person looks before publishing',
                                       'a second Mac', 'the whole town: this is one slice of one year']
        self.receipt['visual_review'] = 'REQUIRED, not done'
        self.receipt['finished'] = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
        (self.dir / 'build-receipt.json').write_text(json.dumps(self.receipt, indent=2) + '\n')
        (self.dir / 'release-notes.md').write_text(notes(self.receipt))
        pointer = self.root / 'latest-tested.json'
        before = json.loads(pointer.read_text()) if pointer.exists() else None
        if before:
            before.pop('previous', None)
        new = pointer.with_suffix('.new')
        new.write_text(json.dumps({'build': self.id, 'sha': self.sha, 'year': self.a.year, 'zip': str(self.zip),
                                   'zip_sha256': self.receipt['zip']['sha256'], 'previous': before}, indent=2) + '\n')
        new.replace(pointer)

    def go(self, stop_after=None):
        steps = {'source': self.source, 'site': self.site, 'export': self.export, 'route': self.route, 'build': self.build,
                 'package': self.package, 'publish-dry-run': self.publish_dry_run}
        for stage in STAGES:
            print(stage, flush=True)
            began = datetime.datetime.now()
            try:
                steps[stage]()
            except Exception as exc:
                self.receipt.update(failed_at=stage, why=str(exc))
                (self.dir / 'failed.json').write_text(json.dumps(self.receipt, indent=2) + '\n')
                raise exc if isinstance(exc, Failed) else Failed(f'{stage}: {type(exc).__name__}: {exc}')
            self.receipt['steps'][stage] = f'{(datetime.datetime.now() - began).total_seconds():.0f} s'
            if stage == stop_after:
                (self.dir / 'stopped.json').write_text(json.dumps(dict(self.receipt, stopped_after=stage), indent=2) + '\n')
                print(f'stopped after {stage}, as asked: {self.dir}')
                return
        self.finish()
        print(f'TESTED {self.dir}')


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def notes(r):
    app, src = r['app'], r['source']
    out = [f"# Chicago {r['year']} Mac preview {r['version']}", '',
           f"- Source: dev `{src['sha']}` ([gate]({src['gate_url']})), scene date {r.get('scene_date')}",
           f"- Unreal {app.get('engine', '5.8.2')}, {app.get('xcode', 'Xcode version not recorded by this builder')}, Apple Silicon only",
           f"- Signing: {r['signing']}", f"- `{r['zip']['file']}`, {r['zip']['bytes']:,} bytes, SHA-256 `{r['zip']['sha256']}`", '', '## Walks', '']
    for name, w in (app.get('walks') or {'short': {'result': app['walk_test']}}).items():
        f, s = w.get('frames'), w.get('summary')
        out.append(f"- {name}: {w['result']}" + (f", {s['measured_m']:.0f} m in {s['measured_seconds']:.0f} s" if s else '')
                   + (f", {f['mean_ms']:.1f} ms a frame on average, {f['p95_ms']:.1f} ms at the 95th percentile" if f else ''))
    out += ['', '## In the slice', '', ', '.join(l['layer'] for l in r['slice']['coverage']), '', '## Not carried from the web app', '',
            f"```json\n{json.dumps(r['slice']['not_carried'], indent=1)}\n```", '', '## Not tested', ''] + [f'- {x}' for x in r['not_tested']]
    if src['newer']:
        out += ['', '## Newer dev commits this build does not have', ''] + [f"- `{c['sha'][:12]}` {c['title']} (gate: {c['gate']})" for c in src['newer']]
    return '\n'.join(out) + '\n'


def report(chosen):
    print(f"building {chosen['sha']}\n  {chosen['chosen_by']}\n  gate: {chosen['gate_url']}")
    for c in chosen['newer']:
        print(f"  skipped newer {c['sha'][:12]} gate {c['gate']}: {c['title'][:80]}")
    if not chosen['newer']:
        print(f'  it is the tip of {BRANCH}')


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--root', type=Path, help='where builds are kept; each run makes a new directory in it')
    p.add_argument('--sha', help='build this validated dev commit instead of the newest')
    p.add_argument('--year', default='1904', choices=sorted(SLICES))
    p.add_argument('--version', help='preview version, like 0.2.0; used by the publish dry run')
    p.add_argument('--engine', type=Path, default=Path('/Users/Shared/Epic Games/UE_5.8'))
    p.add_argument('--repo', type=Path, default=HERE, help='any clone of the repository; it gains a worktree, nothing else')
    p.add_argument('--playwright', type=Path, help='the playwright package directory, when node cannot find it')
    p.add_argument('--heavy-prefix', default='', help='command to run the export and the Unreal build through, such as a job queue')
    p.add_argument('--select-only', action='store_true')
    p.add_argument('--stop-after', choices=STAGES)
    a = p.parse_args()
    try:
        chosen = select(sha=a.sha)
        report(chosen)
        if a.select_only:
            return
        if not a.root:
            raise Refused('--root is needed to build')
        unreal = not a.stop_after or STAGES.index(a.stop_after) >= STAGES.index('build')
        if unreal:
            for problem in (build_slice_app.engine_problem(a.engine), build_slice_app.metal_problem()):
                if problem:
                    raise Refused(problem)
            if not a.version or not re.fullmatch(r'\d+\.\d+\.\d+(-[a-z0-9.]+)?', a.version):
                raise Refused('--version like 0.2.0 is needed to package')
        parent = a.root.expanduser().resolve()
        while not parent.exists():
            parent = parent.parent
        free = shutil.disk_usage(parent).free / 1e9
        if free < FREE_GB:
            raise Refused(f'{free:.0f} GB free at {parent}; a build needs {FREE_GB}')
        Build(a, chosen).go(a.stop_after)
    except Refused as exc:
        sys.exit(f'REFUSED: {exc}')
    except Failed as exc:
        sys.exit(f'FAILED: {exc}\nThe earlier tested build is untouched.')


if __name__ == '__main__':
    main()
