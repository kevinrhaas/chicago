#!/usr/bin/env python3
"""Bring a project's year up to a tiles export (export_tiles.mjs), or leave it as it was.

    python3 run_tiles.py --engine '/Users/Shared/Epic Games/UE_5.8' --project-dir <dir> \\
        --export <export dir> --source <chicago/4d> [--plan] [--allow-partial]
    python3 run_tiles.py --project-dir <dir> --year 1835 --rollback

The update contract (T-1358; docs/unreal/TILES.md):

  1  The export is checked whole before anything else (tiles_bundle.py verify).
  2  The same export twice does nothing: no editor starts, no file is written.
  3  Only units whose stamp changed are imported: a changed file under an old name too.
  4  Only what the ledger lists as this importer's is replaced or removed. Anything else in
     the year's folders is carried over byte for byte, and checked to be.
  5  The import happens in a staging copy. The project's own level is swapped for it only
     when every unit is there and counted; a failure or a kill leaves the project as it was.

The ledger is <project>/ChicagoTiles/<year>.json: every unit with its stamp and its files
with their hashes. The year as it was before the last import stays in
<project>/ChicagoTiles/<year>.previous for --rollback.
"""
from __future__ import annotations

import argparse
import ast
import contextlib
import fcntl
import functools
import json
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import slice_rules  # noqa: E402
import sky_picture  # noqa: E402
import web_fronts  # noqa: E402
import web_paving  # noqa: E402
import web_south  # noqa: E402
import web_fair33  # noqa: E402
import web_photos  # noqa: E402
import web_fair93  # noqa: E402
import web_patches  # noqa: E402
import web_lagoon  # noqa: E402
import web_leaves  # noqa: E402
import web_light  # noqa: E402
import web_water  # noqa: E402
import web_basin  # noqa: E402
import web_relief  # noqa: E402
import ground_grain  # noqa: E402
import life_bundle  # noqa: E402
import life_year  # noqa: E402
import tile_floors  # noqa: E402
import tiles_bundle as tb  # noqa: E402
from run_slice import ENGINE_INI, UPROJECT  # noqa: E402  one viewer project, one set of settings

# No crash report leaves the machine, and no reporter stays behind holding a core.
QUIET = '-ini:EditorSettings:[/Script/UnrealEd.CrashReportsPrivacySettings]:bSendUnattendedBugReports=False'
# Distance fields are derived from a mesh and never saved in it: the project's own editor or cook
# makes them. Making them during an import took most of it, and changing a mesh while its field was
# being made once stopped the editor for good. So they are made last, by a run that changes nothing: finish_shapes.
NO_FIELDS = '-ini:Engine:[/Script/Engine.RendererSettings]:r.GenerateMeshDistanceFields=False'
LEDGER_SCHEMA = 'chicago4d-tiles-ledger/1'


class Kept(Exception):
    """The project was left as it was; the message says why."""


def plants_dir(year: str) -> str:
    return f'Content/ChicagoData/Plants/{year}'   # Source/Chicago4D/ChicagoPlants.cpp reads them there


def year_dirs(year: str) -> list[str]:
    """The folders of Content that hold a year: its assets, its level's own actors, its packed plants and its packed people."""
    return [f'Content/WebSlice/{year}', f'Content/__ExternalActors__/WebSlice/{year}', f'Content/__ExternalObjects__/WebSlice/{year}', plants_dir(year), life_year.life_dir(year)]


def tree(project: Path, year: str) -> dict[str, tuple[int, int]]:
    out = {}
    for d in year_dirs(year):
        for p in (project / d).rglob('*'):
            if p.is_file() and p.name != '.DS_Store':
                s = p.stat()
                out[str(p.relative_to(project))] = (s.st_size, s.st_mtime_ns)
    return out


def package_files(project: Path, name: str) -> list[str]:
    base = 'Content/' + name[len('/Game/'):]
    return [base + x for x in ('.uasset', '.umap', '.uexp', '.ubulk') if (project / (base + x)).is_file()]


def clone(src: Path, dst: Path) -> None:
    """A copy that shares its blocks with the original (APFS), so it costs no time or room."""
    dst.parent.mkdir(parents=True, exist_ok=True)
    if subprocess.run(['cp', '-cRp', str(src), str(dst)], stderr=subprocess.DEVNULL).returncode:
        shutil.rmtree(dst, ignore_errors=True)
        shutil.copytree(src, dst)


def engine_pipelines(engine: Path) -> dict[str, str]:
    """The engine's shared import settings. Every project on the machine reads them, so an
    import must leave them as they were: a script that sets a property on one and then saves
    all dirty packages rewrites it for everybody."""
    d = engine / 'Engine/Plugins/Interchange/Runtime/Content/Pipelines'
    return {f.name: tb.sha256(f) for f in sorted(d.glob('*.uasset'))}


def importer_digest(surfaces: bool) -> str:
    return tb.digest_of([[f, tb.sha256(HERE / f)] for f in ('import_tiles.py', 'tiles_bundle.py', 'tile_floors.py', '../Scripts/ground_contact.py', 'tile_far.py', *(['tile_materials.py'] if surfaces else []))])


def soft_rule() -> str:
    """What says which plants of a building are not solid: two functions of files that hold much else."""
    text = {f: (HERE / f).read_text() for f in ('slice_rules.py', 'import_masters.py')}
    return tb.digest_of([ast.get_source_segment(t, next(n for n in ast.parse(t).body if getattr(n, 'name', '') == name))
                         for (f, t), name in zip(text.items(), ('is_soft', 'let_through'))])


def paving_rule() -> str:
    """The 1893 fair's pavings: how they are built here, and the web's file that holds their numbers."""
    return tb.digest_of([tb.sha256(HERE / 'web_paving.py'), tb.sha256(web_paving.SOURCE), web_fair93.edging()])


def fair93_rule(kind: str) -> str:
    """The 1893 fair's finishes: how the web's code is turned, what it is turned into today, and its two pictures."""
    return tb.digest_of(web_fair93.rule(kind))


def fronts_rule() -> str:
    """The painted house fronts: how the web's code is turned, and what it is turned into today."""
    return tb.digest_of([tb.sha256(HERE / 'web_fronts.py'), web_fronts.fronts_04(), web_fronts.fronts_33(capped=False), web_fronts.fronts_33()])


def south_rule(kind: str) -> str:
    """The South Side of 1933: how the web's code is turned, and what this one of its surfaces is turned into today."""
    return tb.digest_of([tb.sha256(HERE / 'web_south.py'), tb.sha256(HERE / 'web_fronts.py'), web_south.read()[kind]])


def fair33_rule(materials: dict) -> str:
    """1933's grounds, walks, finishes, fence and show windows: how the web's code is turned, what it is turned into today, and what its pictures are baked from."""
    return tb.digest_of([*(tb.sha256(f) for f in web_fair33.sources()), web_fair33.build(materials)])


def photos_rule() -> str:
    """The photographed walls and grounds: how the web's code is turned, what it is turned into today, and the photographs."""
    r = web_photos.read()
    return tb.digest_of([tb.sha256(HERE / 'web_photos.py'), tb.sha256(web_photos.STRIP), *(web_photos.code(r, g) for g in (None, False, True, 'edges'))])


def leaves_rule() -> str:
    """A grown tree's leaves: how the web's code is turned, and what it is turned into today."""
    return tb.digest_of([tb.sha256(HERE / 'web_leaves.py'), web_leaves.read(), web_leaves.sky_share(1.0)])


def stretched_rule() -> str:
    """A shape set down drawn out: the sum that sets its light right."""
    return tb.digest_of([web_fair33.STRETCHED])


@functools.lru_cache(None)
def lagoon_of(year):
    """The basin in Lake Park, as the web lays it on 1871's water (web_lagoon.py)."""
    return web_lagoon.read() if str(year) == '1871' else None


def water_rule(year) -> str:
    """The river and the lake: how the web's code is turned, and what it is turned into today."""
    return tb.digest_of([tb.sha256(HERE / 'web_water.py'), web_water.code(web_water.read(year == '1871', lagoon=lagoon_of(year))), *(web_basin.rule() if year == web_basin.YEAR else [])])


def far_layer(m: dict) -> dict | None:
    """What the web lays over this year's ground with the distance. An export from before January 2027 has it in its pictures of the ground, where it lies at the visitor's feet too, and names no layer; a later one always names it, if only as none.
    Only years with packed ground plants can have it (flora.js, handFarSwardToGround)."""
    if 'far_layer' not in m and m.get('plants'):
        raise tb.Refused('the pictures of this ground have the far prairie in them: export the year again')
    return m.get('far_layer')


def grain_rule(year) -> str:
    """The grain on a tile's own ground: how it is built here, the web's two tiles, how strongly it shows them, and the town's turf in a year that has one."""
    return tb.digest_of([tb.sha256(HERE / 'ground_grain.py'), ground_grain.numbers(),
                         *(tb.sha256(f) for f in (*(ground_grain.WEB / n for n in ('ground-strip-mask.js', 'grass-grain.js')), *ground_grain.turf_files(year)))])


def relief_of(m: dict, units) -> dict:
    """The sheets a building's walls and roof wear, by the web's own rule, for the masters among `units`."""
    files = {tb.master_name(p): HERE.parents[2] / p for p in m['masters']}
    return web_relief.worn({u[8:]: files[u[8:]] for u in units if u.startswith('masters/')}, m['scene']['id'])


def frame_digest() -> str:
    """What only the unit frame/year is made by."""
    return tb.digest_of([[f, tb.sha256(HERE / f)] for f in ('tile_frame.py', 'tile_sky.py', 'slice_rules.py', 'web_light.py')] + [web_light.read()])


# What a visitor stands on or is stopped by; plants and loose goods are looked at only.
WALKABLE = ['terrain', 'streets', 'street-grid', 'frontage', 'wharves', 'working_bank', 'yard-ground', 'enclosures', 'context',
            'context:1871', 'railway', 'horse-railways-1871', 'tunnels-1871', 'coach-house']
# Made solid after whole years were imported. Such a layer is in the stamp of the tiles that hold it, or a
# project from before would keep it hollow: add new ones here. `structures` is a building carried from the
# web's drawing, because its model has parts the web leaves out; `fort-gates` are the shut leaves of its gates.
SOLID_SINCE = ['structures', 'fort-gates']
WALKABLE += SOLID_SINCE
SURFACES = 'surfaces/all'   # the materials every other unit's instances hang from
PLANTS = 'plants/year'      # the packed ground plants, and the actor that holds their shapes
LIFE = 'life/'              # the people: their surfaces, each dress, and the actor that holds them (life_year.py)
TRIES = 8                   # times the editor is started for the people: it stops at random while it imports meshes with bones


def wanted_units(m: dict, importer: str, options: dict, surfaces: bool) -> dict[str, str]:
    units = dict(tb.importable(m, importer, options, frame_digest()))
    for k, t in m['tiles'].items():
        if now := sorted({r['layer'] for r in t.get('meshes', [])} & set(SOLID_SINCE)):
            units[f'tiles/{k}'] = tb.digest_of([units[f'tiles/{k}'], 'solid', now])
        # A shape's own file does not tell a tile how to place it: how far it is drawn, its shadow and whether it
        # stops a walker are set where it stands, so they belong to the tile's stamp too.
        if placed := {p: [(q := m['prototypes'].get(p, {})).get('gone_beyond_m'), q.get('casts_shadow', True), q.get('solid', False), len(q.get('levels', []))]
                      for u in t['uses'] if u.startswith('prototypes/') for p in [Path(u).stem]}:
            units[f'tiles/{k}'] = tb.digest_of([units[f'tiles/{k}'], 'placed', placed])
    if m.get('plants'):
        packed = {f['path']: f['sha256'] for f in m['files'] if f['path'].startswith('plants/')}
    soft = soft_rule()
    units.update({u: tb.digest_of([d, soft]) for u, d in units.items() if u.startswith('masters/')})
    if surfaces:
        grain = grain_rule(m['scene']['id'])
        if layer := far_layer(m):
            grain = tb.digest_of([grain, layer, next(f['sha256'] for f in m['files'] if f['path'] == layer['file']), tb.sha256(ground_grain.WEB / 'prairie-macro.js')])
        kinds = {u: [slice_rules.year_surface(u[10:], w, m['materials'].get(u[10:]))[0] for w in ('Opaque', '_Mask')] for u in units if u.startswith('materials/')}      # tile_materials.py goes by the same rule
        rules = {k: rule() for k, rule in (('FairStreet', paving_rule), ('FairStreetWorn', paving_rule), ('Stretched', stretched_rule), *((k, fronts_rule) for k in slice_rules.FRONTS.values()), *((k, lambda k=k: south_rule(k)) for k in slice_rules.SOUTH.values() if k not in web_south.LOTS), *((k, lambda k=k: fair93_rule(k)) for k in web_fair93.KINDS), *((k, lambda: fair33_rule(m['materials'])) for k in web_fair33.KINDS.values()), ('Photo', photos_rule), ('PhotoGround', photos_rule), ('PhotoEdge', photos_rule), ('Crown', leaves_rule), ('Water', lambda: water_rule(m['scene']['id'])),
                                                  *((k, lambda k=k: web_patches.stamps(m['scene']['id'])[k]) for k in web_patches.NAMED.values())) if any(k in v for v in kinds.values())}
        if slice_rules.numbered(m['materials']):
            rules['numbered'] = 'with caps' if slice_rules.capped(m['materials']) else True      # the houses of 1933 bring their own numbers, and the surface reads them (tile_materials.py `fronted`)
        # A surface is built once, so what one is built from belongs to the stamp of them all.
        units[SURFACES] = tb.digest_of([importer, grain, tb.sha256(HERE / 'web_relief.py'), web_relief.toned(), slice_rules.sky_of(m['scene'])[0], *([rules] if rules else [])])
        units.update({u: tb.digest_of([d, grain]) for u, d in units.items() if u.startswith('tiles/')})
        sheets = tb.digest_of([tb.sha256(HERE / 'web_relief.py'), web_relief.sheets()])
        units.update({f'masters/{k}': tb.digest_of([units[f'masters/{k}'], sheets, worn]) for k, worn in relief_of(m, units).items()})
        if str(m['scene']['id']) == '1904':      # the finish of the coach houses' walls
            files = {f'masters/{tb.master_name(p)}': HERE.parents[2] / p for p in m['masters']}
            units.update({u: tb.digest_of([units[u], {k: web_patches.stamps('1904')[k] for k in sorted(kit)}]) for u, p in files.items() if u in units and (kit := web_patches.kits(p))})
        if worn := web_patches.built(m['scene']['id']):
            units.update({u: tb.digest_of([d, web_patches.stamps(m['scene']['id'])[worn]]) for u, d in units.items() if u.startswith('masters/')})
        for u, two in kinds.items():
            if two != ['Opaque', 'Mask']:
                units[u] = tb.digest_of([units[u], two, *(rules[k] for k in two if k in rules)])
    if m.get('plants'):      # last: their surfaces are copies of the year's own
        wear = {u: units[u] for u in (SURFACES, *(f'materials/{x}' for s in m['plants']['shapes'] for x in m['prototypes'][s['id']]['materials'])) if u in units}
        units[PLANTS] = tb.digest_of([tb.sha256(HERE / 'import_plants.py'), m['plants']['shapes'], packed, m['plants'].get('glow_most'), wear])
    return units


def commandlet(a, staging: Path, script: str, job: Path, log: Path, draws: bool = False, shapes: bool = False) -> int:
    editor = a.engine / 'Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor'
    cmd = [*a.wrap, str(editor), str(next(staging.glob('*.uproject'))), '-run=pythonscript', f'-script={HERE / script}',
           '-unattended', *(['-AllowCommandletRendering', '-RenderOffScreen'] if draws else ['-nullrhi']), '-nosplash', '-nosound', QUIET, *([] if shapes else [NO_FIELDS])]
    with open(log, 'w') as out:
        return subprocess.run(cmd, env=dict(os.environ, TILES_JOB=str(job)), stdout=out, stderr=subprocess.STDOUT).returncode


@contextlib.contextmanager
def alone(project: Path):
    """One import of a project at a time: two would share a staging copy and each undo the other's.
    The lock goes with the process, so a killed import leaves none behind."""
    (project / 'ChicagoTiles').mkdir(exist_ok=True)
    with open(project / 'ChicagoTiles/.lock', 'w') as f:
        try:
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise Kept('another import of this project is running') from None
        yield


def recover(project: Path, year: str) -> None:
    """Finish or undo a swap that was cut off, from its journal."""
    journal = project / f'ChicagoTiles/{year}.journal.json'
    if not journal.is_file():
        return
    j = json.loads(journal.read_text())
    for live, old, new in reversed(j['moves']):
        live, old, new = project / live, project / old, Path(new)
        if new.exists() and not live.exists():
            pass                      # not swapped in yet
        elif live.exists() and not new.exists() and (old.exists() or j['had'].get(str(live.relative_to(project))) is False):
            shutil.rmtree(live)       # swapped in: take it out again
        if old.exists():
            old.rename(live)
    journal.unlink()
    print(f'{year}: an interrupted import was undone')


def swap(project: Path, staging: Path, year: str, ledger: dict, stop_after: int | None = None) -> None:
    keep = project / 'ChicagoTiles'
    keep.mkdir(exist_ok=True)
    previous = keep / f'{year}.previous'
    shutil.rmtree(previous, ignore_errors=True)
    previous.mkdir()
    moves, had = [], {}
    for d in year_dirs(year):
        moves.append((d, str((previous / d.replace('/', '+')).relative_to(project)), str(staging / d)))
        had[d] = (project / d).exists()
    journal = keep / f'{year}.journal.json'
    journal.write_text(json.dumps({'moves': moves, 'had': had}))
    ledger_file = keep / f'{year}.json'
    if ledger_file.is_file():
        shutil.copy2(ledger_file, previous / 'ledger.json')
    try:
        for n, (live, old, new) in enumerate(moves):
            if stop_after is not None and n >= stop_after:
                raise OSError('stopped on purpose, for the test')
            (project / live).parent.mkdir(parents=True, exist_ok=True)
            if (project / live).exists():
                (project / live).rename(project / old)
            if Path(new).exists():
                Path(new).rename(project / live)
        tmp = ledger_file.with_suffix('.tmp')
        tmp.write_text(json.dumps(ledger, indent=1, sort_keys=True) + '\n')
    except OSError as e:
        recover(project, year)
        raise Kept(f'the swap failed and was undone: {e}')
    journal.unlink()
    tmp.replace(ledger_file)


def rollback(project: Path, year: str) -> None:
    previous, keep = project / f'ChicagoTiles/{year}.previous', project / 'ChicagoTiles'
    if not previous.is_dir():
        raise Kept(f'no earlier import of {year} is kept')
    for d in year_dirs(year):
        shutil.rmtree(project / d, ignore_errors=True)
        old = previous / d.replace('/', '+')
        if old.exists():
            old.rename(project / d)
    ledger = previous / 'ledger.json'
    if ledger.is_file():
        ledger.replace(keep / f'{year}.json')
    else:
        (keep / f'{year}.json').unlink(missing_ok=True)
    shutil.rmtree(previous)


def check_result(m: dict, plan: dict, res: dict, staging: Path) -> None:
    """Everything the job asked for is there and adds up, or the project is not touched."""
    if res['errors']:
        raise Kept(f"{len(res['errors'])} import errors: " + '; '.join(f"{e['unit']}: {e['error']}" for e in res['errors'][:4]))
    for u in plan['import']:
        if u in (SURFACES, PLANTS) or u.startswith(LIFE):
            continue   # made and checked by a run of their own
        got = res['units'].get(u)
        if not got or (not got['packages'] and not (u.startswith('tiles/') and not m['tiles'][u[6:]]['meshes'])):
            raise Kept(f'{u} was not imported')
        for name in got['packages']:
            if not package_files(staging, name):
                raise Kept(f'{u}: {name} was not saved')
        if u.startswith('tiles/'):
            t = m['tiles'][u[6:]]
            for what, want in (('instances', t['instances']), ('structures', t['structures']), ('meshes', len(t['meshes']))):
                if got[what] != want:
                    raise Kept(f'{u}: {what} {got[what]}, the export has {want}')
        if u.startswith('prototypes/'):
            want = [lv['triangles'] for lv in m['prototypes'][u[11:]]['levels']]
            if got['lods'] != len(want):
                raise Kept(f"{u}: {got['lods']} detail levels of {len(want)}")


def patches_of(m: dict, job_dir: Path) -> dict:
    """The surfaces the web lays on this export's materials (web_patches.py), and the pictures they ask for."""
    asked = {*(web_patches.worn(k, r) for k, r in m['materials'].items()), web_patches.built(m['scene']['id']) if m.get('masters') else None, *(k for p in m.get('masters') or () if str(m['scene']['id']) == '1904' for k in web_patches.kits(HERE.parents[2] / p))} - {None}
    if not asked:
        return {}
    got = web_patches.read(job_dir / 'patches', m['scene']['id'])
    surfaces = {k: v for k, v in got['surfaces'].items() if k in asked}
    if lost := asked - set(surfaces):
        raise Kept(f'the web has no {sorted(lost)} in this year')
    for k, r in m['materials'].items():      # web_patches.mjs asks for the landmarks' photographs as landmarks.js does
        if web_patches.worn(k, r) == 'Landmark' and r.get('photo') != {'scale': 1, 'bump': True, 'soot': True}:
            raise Kept(f"{k} lays its photographs another way than web_patches.mjs: {r.get('photo')}")
    return {'surfaces': surfaces, 'pictures': {k: v for k, v in got['pictures'].items() if any(k in s['pins'] for s in surfaces.values())}}


def dress(a, m: dict, plan: dict, res: dict, staging: Path, job: dict, job_dir: Path, log: Path) -> None:
    """The second run, over the units just imported."""
    new = SURFACES in plan['import']
    units = [u for u in plan['import'] if u.split('/')[0] in ('materials', 'masters', 'tiles')]
    if not units and not new:
        return
    out = job_dir / 'surfaces.json'
    grain = ground_grain.write(job_dir / 'grain', year=m['scene']['id'], layer=far_layer(m), export=a.export.resolve())
    fair33 = web_fair33.write(job_dir / 'fair33', m['materials'])
    (job_dir / 'job2.json').write_text(json.dumps({**job, 'ground_grain': grain, 'fair33': fair33, 'relief_sheets': web_relief.sheets(), 'relief_worn': relief_of(m, units), 'web_patches': patches_of(m, job_dir), 'web_lagoon': lagoon_of(m['scene']['id']), 'dress': sorted(units), 'surfaces_result': str(out)}, indent=1))
    code = commandlet(a, staging, 'tile_materials.py', job_dir / 'job2.json', log.with_name(log.stem + '.surfaces.log'))
    if not out.is_file():
        raise Kept(f'the surfaces were not finished (exit {code}); see {log.stem}.surfaces.log')
    got = json.loads(out.read_text())
    if got['errors']:
        raise Kept(f"{len(got['errors'])} errors making the surfaces: " + '; '.join(got['errors'][:4]))
    missing = [p for p in got['packages'] if not package_files(staging, p)]
    if missing or not got['packages']:
        raise Kept(f'surfaces were not saved: {missing}')
    res['seconds']['surfaces'] = got['seconds']
    res['dressed'] = got['dressed']
    if new:
        res['units'][SURFACES] = {'packages': got['packages']}


def catch_sky(a, m: dict, plan: dict, res: dict, staging: Path, job: dict, job_dir: Path, log: Path) -> None:
    """The last run: a sky that is caught once is drawn here, off screen, and its files are the frame's own."""
    rule = slice_rules.sky_of(m['scene'])[1]
    if 'frame/year' not in plan['import'] or not rule['caught']:
        return
    out = job_dir / 'sky.json'
    (job_dir / 'job3.json').write_text(json.dumps({**job, 'sky_rule': rule, 'sky_result': str(out)}, indent=1))
    code = commandlet(a, staging, 'tile_sky.py', job_dir / 'job3.json', log.with_name(log.stem + '.sky.log'), draws=True)
    if not out.is_file():
        raise Kept(f'the sky was not finished (exit {code}); see {log.stem}.sky.log')
    got = json.loads(out.read_text())
    if got['error']:
        raise Kept(f"the sky could not be caught: {got['error']}")
    said = [sky_picture.look(job_dir / f'{n}.hdr') for n in ('T_Year_Sky', 'T_Year_SkyLight')]
    if bad := [s for s in said if s['wrong']]:
        raise Kept(f'the caught sky is no sky: {bad}')
    missing = [p for p in got['packages'] if not package_files(staging, p)]
    if missing or not got['packages']:
        raise Kept(f'the sky was not saved: {missing}')
    frame = res['units']['frame/year']
    frame['packages'] = sorted({*frame['packages'], *got['packages']})
    res['seconds']['sky'], res['sky'] = got['seconds'], said


def far_form(a, m: dict, plan: dict, res: dict, staging: Path, job: dict, job_dir: Path, log: Path) -> None:
    """What is seen of a tile that is not loaded: marked by tile_far.py, built by the engine's own builder."""
    if not any(u.startswith(('tiles/', 'prototypes/', 'masters/', 'materials/')) or u == 'frame/year' for u in plan['import'] + plan['retire']):
        return
    if not job['own_level']:
        res['far'] = {'skipped': 'the level was changed by hand, and the far form is a setting of the level'}
        return
    out, t1 = job_dir / 'far.json', time.time()
    (job_dir / 'job5.json').write_text(json.dumps({**job, 'far_result': str(out)}, indent=1))
    code = commandlet(a, staging, 'tile_far.py', job_dir / 'job5.json', log.with_name(log.stem + '.far.log'))
    if not out.is_file():
        raise Kept(f'the far form was not finished (exit {code}); see {log.stem}.far.log')
    got = json.loads(out.read_text())
    if got['error']:
        raise Kept(f"the far form could not be marked: {got['error']}")
    built, editor = log.with_name(log.stem + '.far-build.log'), a.engine / 'Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor'
    with open(built, 'w') as f:
        code = subprocess.run([*a.wrap, str(editor), str(next(staging.glob('*.uproject'))), '-run=WorldPartitionBuilderCommandlet', job['level'], '-Builder=WorldPartitionHLODsBuilder',
                               '-SetupHLODs', '-BuildHLODs', '-AllowCommandletRendering', '-RenderOffScreen', '-unattended', '-nosplash', '-nosound', QUIET, NO_FIELDS], stdout=f, stderr=subprocess.STDOUT).returncode
    text = built.read_text(errors='replace')
    n, wrong = re.findall(r'#### Built (\d+) HLOD actors ####', text), re.findall(r'\]Log(?!Init)\w+: Error: (.*)', text)
    # the engine ends with 1 for any error at all, also for a file of someone else's it cannot read, which is none of ours
    others = [e for e in wrong if e.startswith('Package is unloadable')]
    if len(wrong) > len(others) or (code and not (code == 1 and others)) or not n or (got['actors'] and not int(n[-1])):
        raise Kept(f"the far form was not built (exit {code}, {n}{''.join('; ' + e[:200] for e in wrong if e not in others)}); see {built.name}")
    res['seconds']['far'], res['far'] = round(time.time() - t1, 1), {**got, 'built': int(n[-1])}


def finish_shapes(a, project: Path, year: str, log: Path) -> dict:
    """After the import stands: what the engine derives from each mesh is made now, not in a visitor's first minutes.
    It goes into the engine's own cache, by a mesh's content. An editor adds settings to a project it opens, so it
    opens a copy that is thrown away. A failure is told and the import stays."""
    copy = project.parent / f'{project.name}.shapes-{year}'
    shutil.rmtree(copy, ignore_errors=True)
    try:
        for d in year_dirs(year):
            if (project / d).is_dir():
                clone(project / d, copy / d)
        (copy / 'Config').mkdir(parents=True)
        (copy / 'Config/DefaultEngine.ini').write_text(ENGINE_INI)
        (copy / 'Shapes.uproject').write_text(json.dumps(UPROJECT))
        said, job = copy / 'said.json', copy / 'job.json'
        job.write_text(json.dumps({'root': f'/Game/WebSlice/{year}', 'result': str(said)}))
        code = commandlet(a, copy, 'tile_shapes.py', job, log.with_name(log.stem + '.shapes.log'), shapes=True)
        if not said.is_file():
            return {'finished': False, 'why': f'exit {code}; see {log.stem}.shapes.log'}
        got = json.loads(said.read_text())
    except OSError as e:
        return {'finished': False, 'why': str(e)}
    finally:
        shutil.rmtree(copy, ignore_errors=True)
    return {'finished': got['on'] and got['done'] == got['meshes'], **got}


def plant(a, m: dict, plan: dict, res: dict, export: Path, staging: Path, job: dict, job_dir: Path, log: Path) -> None:
    """The year's packed plants: the actor that holds their shapes, and the files it stands them up from."""
    if PLANTS not in plan['import']:
        return
    out = job_dir / 'plants.json'
    (job_dir / 'job4.json').write_text(json.dumps({**job, 'plant_shapes': m['plants']['shapes'], 'glow_most': m['plants'].get('glow_most') if a.surfaces else None, 'plants_result': str(out)}, indent=1))
    code = commandlet(a, staging, 'import_plants.py', job_dir / 'job4.json', log.with_name(log.stem + '.plants.log'))
    if not out.is_file():
        raise Kept(f'the plants were not finished (exit {code}); see {log.stem}.plants.log')
    got = json.loads(out.read_text())
    if got['errors'] or got['shapes'] != len(m['plants']['shapes']) or not all(package_files(staging, p) for p in got['packages']):
        raise Kept(f"the plants' holder has {got['shapes']} of {len(m['plants']['shapes'])} shapes: " + '; '.join(got['errors'][:4]))
    data = []
    for f in (f for f in m['files'] if f['path'].startswith('plants/')):
        to = f"{plants_dir(job['year'])}/{Path(f['path']).name}"
        clone(export / f['path'], staging / to)
        if tb.sha256(staging / to) != f['sha256']:
            raise Kept(f"{f['path']} did not arrive whole")
        data.append(to)
    res['units'][PLANTS] = {'packages': got['packages'], 'data': data, 'shapes': got['shapes']}
    res['seconds']['plants'] = got['seconds']


def dressed_people(life: dict | None, plan: dict, job_dir: Path) -> dict | None:
    """What the people need before an editor starts: each changed dress joined, and the packed list. So a dress that cannot be joined is refused before the town is imported."""
    todo = [u for u in plan['import'] if u.startswith(LIFE)]
    if not todo:
        return None
    import join_people
    t1, joined, rows = time.time(), job_dir / 'joined', []
    joined.mkdir()
    try:
        for d in sorted(life['dresses']):
            if f'life/dresses/{d}' in todo:
                what = f'the dress {d} cannot be joined'
                rows.append(join_people.join(life['folder'] / life['dresses'][d]['file'], joined, join_people.ASSETS))
        what = 'the list of the people cannot be packed'
        packed = life_year.packed(life, life_year.garments_of(life['folder'], life)) if life_year.HOLDER in todo else None
    except ValueError as e:
        raise Kept(f'{what}: {e}') from None
    return {'todo': todo, 'folder': joined, 'joined': rows, 'packed': packed, 'seconds': time.time() - t1}


def people(a, life: dict | None, ready: dict | None, res: dict, staging: Path, job: dict, job_dir: Path, log: Path) -> None:
    """The year's people: each changed dress imported, the actor that holds them all, and the packed list."""
    if not ready:
        return
    t1, out, todo = time.time() - ready['seconds'], job_dir / 'life.json', ready['todo']
    (job_dir / 'job6.json').write_text(json.dumps({**job, 'import': todo, 'life': {'folder': str(ready['folder']), 'joined': ready['joined'], 'dresses': sorted(life['dresses']), 'result': str(out)}}, indent=1))
    said = f'{log.stem}.life-%d.log'
    for turn in range(1, TRIES + 1):
        code = commandlet(a, staging, 'import_life.py', job_dir / 'job6.json', log.with_name(said % turn))
        if out.is_file():
            break
        print(f'the editor stopped while it imported the people (exit {code}); see {said % turn}. It goes on after the last finished dress', file=sys.stderr, flush=True)
    else:
        raise Kept(f'the people were not finished in {TRIES} tries; see {said % TRIES}')
    got = json.loads(out.read_text())
    if got['error']:
        raise Kept(f"the people could not be imported: {got['error'].strip().splitlines()[-1]}; see {said % turn}")
    for u in todo:
        r = got['units'].get(u)
        if not r or not r['packages'] or not all(package_files(staging, p) for p in r['packages']):
            raise Kept(f'{u} was not imported')
        if u.startswith('life/dresses/') and (len(r['levels']) != 3 or not all(v['vertices'] and v['optimize_for_instancing'] for v in r['levels']) or len(r['plays_s']) != 3):
            raise Kept(f'{u} came in without all its levels and movements: {r}')
        res['units'][u] = r
    if life_year.HOLDER in todo:
        to = f"{life_year.life_dir(job['year'])}/people.bin"
        (staging / to).unlink(missing_ok=True)
        (staging / to).parent.mkdir(parents=True, exist_ok=True)
        (staging / to).write_bytes(ready['packed'])
        res['units'][life_year.HOLDER].update(data=[to], people=len(life['people']))
    res['seconds']['people'], res['people'] = round(time.time() - t1, 1), {'people': len(life['people']), 'dresses_imported': len(ready['joined']), 'editor_starts': turn}


def as_it_was(project: Path, staging: Path, units: dict) -> list[str]:
    """A unit that is kept keeps its own files. The steps of a run write some of them again, such as the pictures all surfaces share:
    the same picture in other bytes, which then are not what the ledger says, and build_year_app.py refuses the year (2026-12-28)."""
    back = [f for r in units.values() for f in r['files'] if (project / f).is_file() and (not (staging / f).is_file() or tb.sha256(staging / f) != tb.sha256(project / f))]
    for f in back:
        (staging / f).unlink(missing_ok=True)
        clone(project / f, staging / f)
    return back


def update(a) -> dict:
    t0 = time.time()
    importer = importer_digest(a.surfaces)
    project, export, source = a.project_dir.expanduser().resolve(), a.export.resolve(), a.source.resolve()
    try:
        m = tb.verify(export, source)
    except tb.Refused as e:
        raise Kept(f'the export is not whole: {e}')
    if m['partial'] and not a.allow_partial:
        raise Kept('the export holds only part of the year; --allow-partial takes it as a year of its own')
    if a.surfaces and (lost := slice_rules.broken_promises(m)):
        raise Kept(f"{len(lost)} surface(s) the web draws in its shader would come in plain: {'; '.join(lost[:4])}")
    year = m['scene']['id']
    life, folder = None, a.life.resolve() if a.life else export
    if a.life and a.drop_life:
        raise Kept('--life brings people and --drop-life takes them out: say one of the two')
    if not a.drop_life and (a.life or (export / 'LIFE.json').is_file()):
        try:
            life = {**life_bundle.verify(folder, year, source), 'folder': folder}
            life_bundle.of_town(life, m)      # verify looks for a town only in the people's own folder, and --life may name another
        except life_bundle.Refused as e:
            raise Kept(f'the people are not whole: {e}')
    recover(project, year)
    ledger_file = project / f'ChicagoTiles/{year}.json'
    ledger = json.loads(ledger_file.read_text()) if ledger_file.is_file() else None
    before = tree(project, year)
    # The packed lists of people and plants are read as they lie, and are few: one cut short or changed is brought again. The engine's own files are only looked for
    # here, since a year has thousands; build_year_app.py reads them all.
    spoilt = lambda f, sha: f not in before or (f.startswith('Content/ChicagoData/') and tb.sha256(project / f) != sha)
    broken = {u for u, r in (ledger or {}).get('units', {}).items() if any(spoilt(f, sha) for f, sha in r['files'].items())}
    options = {'loading_range_m': a.loading_range, 'game_mode': a.game_mode}
    level = f'/Game/WebSlice/{year}/Maps/Year{year}'
    fresh = not package_files(project, level)
    if fresh and ledger:
        broken |= set(ledger['units'])
    wanted = {**wanted_units(m, importer, options, a.surfaces), **(life_year.units(folder, life) if life else {})}
    plan = tb.difference(wanted, None if fresh else ledger, broken)
    summary = {'year': year, 'payload_digest': m['payload_digest'], 'import': len(plan['import']), 'retire': len(plan['retire']), 'keep': len(plan['keep'])}
    if not plan['import'] and not plan['retire']:
        return {**summary, 'unchanged': True, 'seconds': round(time.time() - t0, 1)}
    if PLANTS in plan['retire'] and not a.drop_plants and not a.plan:
        raise Kept(f"the level has {ledger['units'][PLANTS].get('shapes')} shapes of ground plants and this export has none: pack them (export_tiles.mjs --plants), or say --drop-plants")
    if not life and any(u.startswith(LIFE) for u in plan['retire']) and not a.drop_life and not a.plan:
        raise Kept(f"the level has {ledger['units'][life_year.HOLDER].get('people')} people and this run brings none: name their export (--life), or say --drop-life")
    if a.plan:
        return {**summary, 'units': plan['import'][:200], 'retired': plan['retire'][:200]}

    staging = project.parent / f'{project.name}.staging-{year}'
    shutil.rmtree(staging, ignore_errors=True)
    (staging / 'Content').mkdir(parents=True)
    (staging / 'Config').mkdir()
    (staging / 'Staging.uproject').write_text(json.dumps(UPROJECT))
    (staging / 'Config/DefaultEngine.ini').write_text(ENGINE_INI)
    for d in year_dirs(year):
        if (project / d).is_dir():
            clone(project / d, staging / d)
    had = (ledger or {}).get('units', {})
    owned = {f for r in had.values() for f in r['files']} | set((ledger or {}).get('level_files', {}))
    drop = [u for u in plan['import'] + plan['retire'] if u in had]
    for u in drop:
        for f in had[u]['files']:
            (staging / f).unlink(missing_ok=True)
    theirs = {f: tb.sha256(staging / f) for f in before if f not in owned}
    if fresh and any('/__External' in f for f in theirs):
        raise Kept(f"{level} is gone but actors of it are still there: put the level back, or remove them")
    job_dir = staging / 'job'
    job_dir.mkdir()
    job = {'export': str(export), 'source': str(source), 'year': year, 'sky': slice_rules.sky_of(m['scene'])[0], 'root': f'/Game/WebSlice/{year}', 'level': level, **options,
           'own_level': fresh or all(f in owned for f in package_files(project, level)),
           'import': plan['import'], 'masters': {f'masters/{tb.master_name(p)}': p for p in m['masters']},
           'master_names': {p: tb.master_name(p) for p in m['masters']}, 'result': str(job_dir / 'result.json')}
    if len(set(job['master_names'].values())) != len(job['master_names']):
        raise Kept('two building masters share one Unreal name')
    floors = tile_floors.turn(m, export, source, job['masters'], plan['import'], set(WALKABLE), job_dir / 'turned')
    job.update(walkable=WALKABLE, turned={u: r['file'] for u, r in floors.items()})
    if any(r['dark'] for r in floors.values()):
        raise Kept(f"turned floors keep normals that point down: {[u for u, r in floors.items() if r['dark']][:5]}")
    (job_dir / 'job.json').write_text(json.dumps(job, indent=1))
    log = a.log or project.parent / f'{project.name}.import-{year}.log'
    shared = engine_pipelines(a.engine)
    try:
        ready = dressed_people(life, plan, job_dir)
        t1 = time.time()
        code = commandlet(a, staging, 'import_tiles.py', job_dir / 'job.json', log)
        editor_s = round(time.time() - t1, 1)
        if engine_pipelines(a.engine) != shared:
            changed = [f for f, h in engine_pipelines(a.engine).items() if shared.get(f) != h]
            raise Kept(f"ENGINE FILES CHANGED while this import ran ({', '.join(changed)}): tell everyone who shares this engine")
        if not (job_dir / 'result.json').is_file():
            raise Kept(f'the import stopped before it finished (exit {code}); see {log}')
        res = json.loads((job_dir / 'result.json').read_text())
        check_result(m, plan, res, staging)
        if a.surfaces:
            dress(a, m, plan, res, staging, job, job_dir, log)
            if engine_pipelines(a.engine) != shared:
                raise Kept('ENGINE FILES CHANGED while the surfaces were made: tell everyone who shares this engine')
        catch_sky(a, m, plan, res, staging, job, job_dir, log)
        plant(a, m, plan, res, export, staging, job, job_dir, log)
        if engine_pipelines(a.engine) != shared:
            raise Kept('ENGINE FILES CHANGED while the plants were imported: tell everyone who shares this engine')
        people(a, life, ready, res, staging, job, job_dir, log)
        if engine_pipelines(a.engine) != shared:
            raise Kept('ENGINE FILES CHANGED while the people were imported: tell everyone who shares this engine')
        far_form(a, m, plan, res, staging, job, job_dir, log)
        back = as_it_was(project, staging, {u: had[u] for u in plan['keep']})
        for f, sha in theirs.items():
            if not (staging / f).is_file() or tb.sha256(staging / f) != sha:
                raise Kept(f'{f} is not this importer\'s and would have been changed')
        if tree(project, year) != before:
            raise Kept('the project changed while the import ran; run it again')
        units = {u: had[u] for u in plan['keep']}
        for u in plan['import']:
            r = res['units'][u]
            files = [f for name in r.pop('packages') for f in package_files(staging, name)] + r.pop('data', [])
            units[u] = {'stamp': wanted[u], 'files': {f: tb.sha256(staging / f) for f in files}, **r}
        mine = {f for r in units.values() for f in r['files']}
        level_files = {f: tb.sha256(staging / f) for f in tree(staging, year) if f not in mine and f not in theirs}
        new = {'schema': LEDGER_SCHEMA, 'year': year, 'level': level, 'payload_digest': m['payload_digest'], 'source_commit': m['source']['commit'],
               'importer': importer, 'options': options, 'units': units, 'level_files': level_files}
        swap(project, staging, year, new, a.stop_swap_after)
    except Kept:
        if not a.keep_staging:
            shutil.rmtree(staging, ignore_errors=True)
        raise
    shutil.rmtree(staging, ignore_errors=True)
    shapes = finish_shapes(a, project, year, log) if any(u.startswith(('prototypes/', 'masters/', 'tiles/')) for u in plan['import']) else None
    return {**summary, 'shapes': shapes, 'imported_units': {k: sum(u.startswith(k) for u in plan['import']) for k in ('materials', 'prototypes', 'masters', 'tiles', 'frame', 'surfaces', 'plants', 'life')}, 'people': res.get('people'),
            'dressed': res.get('dressed'), 'floors_turned_up': {k: sum(r['turned'] for u, r in floors.items() if u.startswith(k)) for k in ('masters', 'tiles')},
            'daylight': res.get('daylight'), 'caught_sky': res.get('sky'), 'far': res.get('far'), 'settings_as_ours': (project / 'Config/DefaultEngine.ini').read_text() == ENGINE_INI,
            'not_ours_kept': len(theirs), 'kept_files_put_back': len(back), 'streaming': res.get('streaming'), 'editor_seconds': editor_s, 'phases': res['seconds'],
            'content_mb': round(sum(s for s, _ in tree(project, year).values()) / 1e6), 'files': len(tree(project, year)), 'seconds': round(time.time() - t0, 1), 'log': str(log)}


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--project-dir', type=Path, required=True)
    p.add_argument('--engine', type=Path)
    p.add_argument('--export', type=Path)
    p.add_argument('--source', type=Path)
    p.add_argument('--year')
    p.add_argument('--plan', action='store_true', help='say what would change and stop')
    p.add_argument('--allow-partial', action='store_true')
    p.add_argument('--drop-plants', action='store_true', help='take the ground plants out of a level that has them, when the export has none')
    p.add_argument('--life', type=Path, help="the people's export (life_export.mjs), when it is not in the same folder as the town's")
    p.add_argument('--drop-life', action='store_true', help='take the people out of a level that has them, and leave alone any that lie beside the tiles')
    p.add_argument('--rollback', action='store_true')
    p.add_argument('--loading-range', type=float, default=1200, help='metres round the visitor kept loaded')
    p.add_argument('--game-mode', help="a class path for the level's game mode, e.g. the native walker's")
    p.add_argument('--no-surfaces', dest='surfaces', action='store_false', help="leave Interchange's own materials, which ignore vertex colour and tints")
    p.add_argument('--wrap', type=lambda s: s.split(), default=[], help='a command to run the editor through')
    p.add_argument('--log', type=Path)
    p.add_argument('--keep-staging', action='store_true')
    p.add_argument('--stop-swap-after', type=int, help=argparse.SUPPRESS)   # the test's cut-off swap
    a = p.parse_args()
    project = a.project_dir.expanduser().resolve()
    try:
        if a.rollback:
            if not a.year:
                p.error('--rollback needs --year')
            with alone(project):
                rollback(project, a.year)
            print(json.dumps({'year': a.year, 'rolled_back': True}))
            return 0
        if not (a.export and a.source and (a.engine or a.plan)):
            p.error('--engine, --export and --source are needed to import')
        if not project.is_dir():
            (project / 'Content').mkdir(parents=True)
            (project / 'Config').mkdir()
            (project / 'ChicagoYears.uproject').write_text(json.dumps(UPROJECT, indent=2) + '\n')
            (project / 'Config/DefaultEngine.ini').write_text(ENGINE_INI)
        with alone(project):
            done = update(a)
        day = done.get('daylight') or {}
        if str(day.get('sky_from', '')).startswith('nothing'):
            print(f"WARNING: {done['year']} stands under a {day['sky']} sky by default, from {day['sky_from']}. Export it again.", file=sys.stderr)
        print(json.dumps(done))
        return 0
    except Kept as e:
        print(f'NOT IMPORTED, the project is as it was: {e}', file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
