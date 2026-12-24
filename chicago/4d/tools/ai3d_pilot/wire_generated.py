#!/usr/bin/env python3
"""Put chosen generated pieces into the interiors (owner 2026-12-18, furniture collection).

  python3 tools/ai3d_pilot/wire_generated.py picks.json [--era 1871] [--scene]

picks.json: [{"glb": polished GLB path, "piece": name, "kind": kind, "source": "aic:N" |
"met:N" | "si:..." | "reconstructed:...", "credit": text, "made_by": year, "height_m": the object's height, "regions": [...]}]

Each pick is copied to interiors/furniture/generated/<era>/<piece>.glb and becomes a model
"<procedural model>_g<piece>" that keeps the procedural spec as its fallback and carries
glb {file, source, credit, made}. The kind uses it from five years before the object's date
to 30 years after, inside the kind's own span; the procedural entries are split around it.
With --scene only the named scene year changes. Beyond the last dated entry (1933),
reuse the last procedural shape for the fallback, without filling the intervening years.
A pick can specify a display label and a turn in degrees for a reviewed orientation.
A kind models.json does not place yet (a new kind) is skipped: it needs furnishing rules first.
"""
import json, os, shutil, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MJ = os.path.join(ROOT, 'interiors/furniture/models.json')
picks = json.load(open(sys.argv[1]))
era = sys.argv[sys.argv.index('--era') + 1] if '--era' in sys.argv else '1871'
scene = '--scene' in sys.argv
k = json.load(open(MJ))
done, skipped = [], []
for p in picks:
    kind = p['kind']
    if kind not in k['kinds']: skipped.append((p['piece'], 'new kind')); continue
    ents = k['kinds'][kind]; ents = ents if isinstance(ents, list) else [ents]
    if scene:
        lo = hi = int(era)
        latest = max(ents, key=lambda e: e['years'][1])
        if lo > latest['years'][1]:
            ents = [*ents, {'years': [lo, hi], 'model': latest['model']}]
    else:
        lo, hi = p['made_by'] - 5, p['made_by'] + 30
    out = []; base = None
    for e in ents:
        y0, y1 = e.get('years', [1600, 2100])
        if y1 < lo or y0 > hi or e['model'].endswith('_g' + p['piece']):
            out.append(e); continue
        m = e['model']; g = k['models'][m].get('glb')
        base = base or (m[:m.rindex('_g')] if g and '_g' in m else m)   # a generated model's own fallback name
        if y0 < lo: out.append({**e, 'years': [y0, lo - 1]})
        out.append({**e, 'years': [max(y0, lo), min(y1, hi)], 'model': None})
        if y1 > hi: out.append({**e, 'years': [hi + 1, y1]})
    if not base: skipped.append((p['piece'], f'kind has no years {lo}-{hi}')); continue
    mid = f"{base}_g{p['piece']}"
    rel = f"{era}/{p['piece']}.glb"
    dst = os.path.join(ROOT, 'interiors/furniture/generated', rel)
    os.makedirs(os.path.dirname(dst), exist_ok=True); shutil.copyfile(p['glb'], dst)
    spec = {key: v for key, v in k['models'][base].items() if key != 'glb'}   # the procedural fallback
    spec['glb'] = {'file': rel, 'source': p['source'], 'credit': p['credit'],
                   'made': 'TRELLIS.2 image-to-3D from ' + ('an AI-drawn reference picture (reconstructed, not evidence)' if p['source'].startswith('reconstructed') else 'the museum photo') + ', polished (tools/ai3d_pilot)'}
    if p.get('label'): spec['glb']['label'] = p['label']
    if p.get('regions'): spec['glb']['regions'] = p['regions']
    # The piece's own size at true scale (its height from the museum's dimensions, else the
    # procedural height), and a quarter turn when the image-to-3D model came out lying across its
    # slot (long side front to back where the slot is long side to side, or the reverse). The
    # procedural size and the plan's footprint stay; the drawn piece keeps its own proportions
    # and is scaled down only where it is wider or deeper than the footprint allows.
    import trimesh
    ex, ey, ez = (lambda b: b[1] - b[0])(trimesh.load(p['glb']).bounds)
    nw, nh, nd = spec['size']
    turn = 90 if (nw > 1.5 * nd and ez > 1.5 * ex) or (nd > 1.5 * nw and ex > 1.5 * ez and nd > 0.1) else 0
    turn = p.get('turn', turn)
    if turn % 90: raise ValueError('turn must be a multiple of 90 degrees')
    if turn % 180: ex, ez = ez, ex
    H = p.get('height_m') or nh; s = H / ey
    spec['glb']['size'] = [round(ex * s, 3), round(H, 3), round(ez * s, 3)]
    if turn: spec['glb']['turn'] = turn
    k['models'][mid] = spec
    for e in out:
        if e['model'] is None: e['model'] = mid
    # neighbouring entries of one model and contiguous years merge back
    merged = []
    for e in sorted(out, key=lambda e: e.get('years', [0])[0]):
        if merged and merged[-1]['model'] == e['model'] and {**merged[-1], 'years': None} == {**e, 'years': None} \
           and merged[-1]['years'][1] + 1 >= e['years'][0]:
            merged[-1] = {**merged[-1], 'years': [merged[-1]['years'][0], e['years'][1]]}
        else: merged.append(e)
    k['kinds'][kind] = merged
    done.append((p['piece'], mid, lo, hi))
open(MJ, 'w').write(json.dumps(k, indent=1, ensure_ascii=False) + '\n')
for d in done: print('wired', *d)
for s in skipped: print('skipped', *s)
