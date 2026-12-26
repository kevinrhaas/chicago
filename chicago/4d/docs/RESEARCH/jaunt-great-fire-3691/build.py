#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""The Great Chicago Fire jaunt (T-3691). The owner, 2026-11-19: "i definitiely want a follow the
chicago fire like a timeline and you follow the start of the fire and you see it engulf an area
and then you move to the next stop and see that, through burning the north side, etc. you shoul be
sure to make it seasonal time of day etc"; "its ok and good if we look at the main landmarks and
watch them burn along with the whole streetscape".

Fourteen stops in the fire's order, each at its date and hour (a stop's `date` + `hour` is the fire's
clock, which renderers/web/js/city-fire.js reads, T-3687), from the claims in claims.py. Each stop
is a viewpoint of its own in data/scenes/1871.json (ANCHORS below: a stand in the street, looking at
the landmark, at a distance where the building and the fire read), so that a landmark arriving
later under its own structure id does not move or hold the stop. Each stop is staged with unnamed
figures of the crowd (renderers/web/js/jaunt-stage.js); the named people of the night are told in
the text and cast once 1871 has their cards (T-3690).

    python3 docs/RESEARCH/jaunt-great-fire-3691/build.py           # write
    python3 docs/RESEARCH/jaunt-great-fire-3691/build.py --check   # the jaunt is as built

It writes data/jaunts/the-great-fire.json, its viewpoints in data/scenes/1871.json and its
narration direction (data/narration/direction/the-great-fire.json; nothing is recorded). The
grade-band tellings and the 18+ telling are words files built by
docs/RESEARCH/jaunt-grade-versions-3621/versions.py from this base.
"""
import json
import copy
import functools
import math
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE))
import claims as C  # noqa: E402
import scenes_3917 as F17  # noqa: E402

ID = 'the-great-fire'
TITLE = 'The Great Chicago Fire'
SCENE_PATH = ROOT / 'data/scenes/1871.json'

# ── the viewpoints: (id, label, short, stand e, stand n, the landmark e, n) ──────────────────
# Corners from the modern street grid, which keeps the 1871 lines (State and Madison is the
# survey's own corner): the stand is in the street, the landmark the building or its corner.
ANCHORS = [
    # T-3814: as dev has it since T-3689 built the O'Leary lot on the 1871 plan's DeKoven Street (~35 m north of
    # today's): the stand before the cottage, looking at the barn's middle (oleary_barn_1871).
    ('fire_oleary_barn', "DeKoven Street, before the O'Leary cottage, looking at the barn behind it", "O'Leary barn", (-311.0, -1962.0), (-319.0, -1927.0)),
    # T-3831: the target is where the stand's line meets the church's Mather Street side (the church is built at -246..-216 E,
    # -1531..-1519 N), so the church and Bateham's mills east of it are framed together and the people getting away start
    # in the street before it; the old target, up Clinton Street, left the church at the view's right edge.
    ('fire_st_pauls', "Clinton Street south of Mather, looking at St. Paul's church and Bateham's mills", "St. Paul's church", (-266.0, -1560.0), (-241.6, -1530.9)),
    # T-3751 (the owner, 2026-11-26: "The narration says the user is on Jackson Street, but the scene appears to be
    # elsewhere"): the stand was 60 m up Franklin, on Quincy; now the north-west corner of Jackson and Franklin
    # (the plan's corner at 220.8, -958.4), looking across at the stable on the south-east corner.
    ('fire_parmelee_stables', 'Jackson and Franklin, looking across the corner at the new Parmelee stable', 'Parmelee stable', (212.8, -950.4), (240.0, -985.0)),
    ('fire_court_house', 'Clark Street at Washington, looking at the Court House in its square', 'Court House', (580.0, -408.0), (507.0, -330.0)),
    # T-3831: the target is where the stand's line meets the Sherman House's Randolph Street front, looking at the hotel's
    # middle; the old one, east of Clark Street, put the hotel 56 degrees off the view's centre, outside it.
    ('fire_sherman_house', 'The Court House square at Clark and Randolph, looking at the Sherman House', 'Sherman House', (560.0, -284.0), (549.2, -248.1)),
    ('fire_crosbys', "Washington Street between Dearborn and State, looking at Crosby's Opera House", "Crosby's Opera House", (770.0, -400.0), (770.0, -366.0)),
    # T-3846: the stand was on State Street's east walk 25 m south of the stable, looking along the fronts of the block
    # south of it, so the nearest front filled the view and the stable was not seen. It is now in State Street's roadway
    # at the foot of the viaduct, level with the stable's yard, looking across the yard at the stable's State Street side.
    ('fire_state_kinzie', 'The foot of the State Street viaduct, looking at the corner of Kinzie Street', 'State and Kinzie', (816.0, 226.0), (852.0, 258.0)),
    ('fire_water_works', 'Chicago Avenue at the lake shore, looking at the Water Tower and the pumping works', 'Water Works', (1090.0, 1100.0), (1165.0, 1156.0)),
    # T-3917: on the sand at the foot of Erie Street, looking north-east over the water's edge where
    # the people stand in it (scenes_3917.py reads the edge).
    (F17.SANDS, "The lake shore at the foot of Erie Street, looking north-east over the water", 'The sands', F17.SANDS_STAND, F17.SANDS_TARGET),
    # T-4629 (the owner's audit, 2026-12-24: the Tribune start point "drops you in a two-metre alley facing a brick wall, with
    # one view inside the wall"): the stand was 30 m north-west of the crossing, inside the block. It is now on the walk at
    # the crossing's north-west corner, looking across Dearborn and Madison streets at the Tribune's corner (the building
    # stands at 716-750 E, -540..-560 N).
    ('fire_tribune', 'Dearborn and Madison, looking at the Tribune building on its corner', 'Tribune building', (700.5, -523.5), (731.0, -552.0)),
    ('fire_field_leiter', "State and Washington, looking at Field, Leiter and Co.'s marble store", 'Field, Leiter & Co.', (832.0, -402.0), (856.0, -372.0)),
    # T-3917: on Harrison Street's south walk east of State Street, looking north-east along the north side of Harrison to the small
    # frame house and the Wabash Avenue Methodist Church beyond it (the church is built at 939-969 E, -1365..-1345 N).
    (F17.HARRISON, 'Harrison Street east of State, looking across at its north side toward the Wabash Avenue church', 'Harrison Street', F17.HARRISON_STAND, F17.HARRISON_TARGET),
    # T-3751 (the owner, 2026-11-26: "The narration describes a burned park, but the park appears undamaged"): the
    # stand is at the south side of Washington Square (the square is 570-671 E, 1391-1437 N), so the whole burnt
    # park, its families' goods and the house beyond (T-3689 builds it at 612-628 E, 1475-1487 N) are in the view.
    ('fire_ogden_house', 'Washington Square, looking at the house of Mahlon D. Ogden', 'Ogden house', (616.0, 1400.0), (620.0, 1481.0)),
    # 2026-12-26: moved 82 m east with the graves, when North Clark Street went back to its own line.
    ('fire_old_cemetery', 'The old City Cemetery in Lincoln Park, looking south over the burning North Side', 'Old cemetery', (552.0, 2870.0), (502.0, 2420.0)),
]
ANCHOR = {a[0]: a for a in ANCHORS}


def hd(a, b):
    return round((math.degrees(math.atan2(b[0] - a[0], b[1] - a[1])) + 360) % 360, 1)


def scene_anchor(a):
    aid, label, short, stand, target = a
    return {'id': aid, 'label': label, 'short': short, 'glyph': 'street', 'local_e': stand[0], 'local_n': stand[1], 'yaw_deg': hd(stand, target)}


# ── the crowd (unnamed figures; the dress is a figure the town draws, L-1871-great-fire-jaunt) ─
MEN = ['mahoney_patrick_1835', 'bardwell_otis_1835', 'peck_philip_1835', 'glessner_john_j_1904', 'anonymous_working_driver_1904']
WOMEN = ['flynn_mary_1835_dress_study', 'reynolds_mary_1904_maid', 'ryan_kate_1904_cook']
CHILDREN = ['child_boy_1904', 'child_girl_1904']


def frame(aid):
    _, _, _, stand, target = ANCHOR[aid]
    de, dn = target[0] - stand[0], target[1] - stand[1]
    L = math.hypot(de, dn)
    f = (de / L, dn / L)
    r = (f[1], -f[0])          # the stand looking at the landmark has this on its right
    return stand, target, f, r, L


def mark(aid, a, b):
    """`a` m from the stand toward the landmark, `b` m to the right."""
    stand, _, f, r, _ = frame(aid)
    return [round(stand[0] + a * f[0] + b * r[0], 2), round(stand[1] + a * f[1] + b * r[1], 2)]


_CONTEXT = None


_LANDMARKS = None


def landmarks():
    """T-3814: the scene's own structures' footprints (local ENU polygons), which stand where the
    context's buildings were dropped for them: a figure is not put inside the Field, Leiter store."""
    global _LANDMARKS
    if _LANDMARKS is None:
        _LANDMARKS = []
        for sid in json.loads(SCENE_PATH.read_text()).get('structure_ids', []):
            f = ROOT / f'data/sidecars/1871/{sid}.json'
            if not f.exists(): continue
            sc = json.loads(f.read_text())
            # Open ground (Washington Square, the old cemetery, the sands) is what the crowd stands on.
            form = json.loads((ROOT / f'data/structures/{sid}.json').read_text())['phases'][-1].get('form') or {}
            if (form.get('kind') or {}).get('value') == 'open_ground': continue
            pl, poly = sc.get('placement') or {}, (sc.get('footprint') or {}).get('polygon') or []
            th = math.radians(pl.get('rotation_deg', 0)); c, sn = math.cos(th), math.sin(th)
            _LANDMARKS.append([(pl.get('local_e', 0) + u * c + v * sn, pl.get('local_n', 0) - u * sn + v * c) for u, v in poly])
    return _LANDMARKS


def _poly_gap(p, poly):
    """Metres from p to the polygon `poly` (0 inside)."""
    inside, best = False, 1e9
    for i in range(len(poly)):
        (x1, y1), (x2, y2) = poly[i], poly[(i + 1) % len(poly)]
        if (y1 > p[1]) != (y2 > p[1]) and p[0] < (x2 - x1) * (p[1] - y1) / (y2 - y1) + x1: inside = not inside
        dx, dy = x2 - x1, y2 - y1
        t = max(0, min(1, ((p[0] - x1) * dx + (p[1] - y1) * dy) / (dx * dx + dy * dy or 1)))
        best = min(best, math.hypot(p[0] - x1 - t * dx, p[1] - y1 - t * dy))
    return 0.0 if inside else best


def clearance(p):
    """Metres from p to the nearest building the 1871 context draws (data/context/1871.json), or
    the scene's own structures (T-3814)."""
    global _CONTEXT
    if _CONTEXT is None:
        _CONTEXT = json.loads((ROOT / 'data/context/1871.json').read_text())['buildings']
    best = min([1e9] + [_poly_gap(p, poly) for poly in landmarks() if any(abs(x - p[0]) < 120 and abs(y - p[1]) < 120 for x, y in poly)])
    for b in _CONTEXT:
        if abs(b['e'] - p[0]) > 60 or abs(b['n'] - p[1]) > 60:
            continue
        th = math.radians(b['bearing_deg'])
        de, dn = p[0] - b['e'], p[1] - b['n']
        u, v = de * math.cos(th) - dn * math.sin(th), de * math.sin(th) + dn * math.cos(th)
        best = min(best, math.hypot(max(0, abs(u) - b['width_m'] / 2), max(0, abs(v) - b['depth_m'] / 2)))
    return best


_GROUNDS = None


def drawn_clearance(p):
    """T-3817: clearance() as the town is drawn: city-context.js drops a context building whose
    middle stands inside one of the scene's own structures (the Court House square's open ground
    among them), so those do not stand in anyone's way. clearance() keeps them, and every mark it
    has placed stays where it was; the T-3817 staging measures against this."""
    global _GROUNDS, _CONTEXT
    if _GROUNDS is None:
        _GROUNDS = []
        for sid in json.loads(SCENE_PATH.read_text()).get('structure_ids', []):
            f = ROOT / f'data/sidecars/1871/{sid}.json'
            if not f.exists(): continue
            sc = json.loads(f.read_text())
            pl, poly = sc.get('placement') or {}, (sc.get('footprint') or {}).get('polygon') or []
            th = math.radians(pl.get('rotation_deg', 0)); c, sn = math.cos(th), math.sin(th)
            _GROUNDS.append([(pl.get('local_e', 0) + u * c + v * sn, pl.get('local_n', 0) - u * sn + v * c) for u, v in poly])
    if _CONTEXT is None:
        _CONTEXT = json.loads((ROOT / 'data/context/1871.json').read_text())['buildings']
    best = min([1e9] + [_poly_gap(p, poly) for poly in landmarks() if any(abs(x - p[0]) < 120 and abs(y - p[1]) < 120 for x, y in poly)])
    for b in _CONTEXT:
        if abs(b['e'] - p[0]) > 60 or abs(b['n'] - p[1]) > 60:
            continue
        if any(len(g) >= 3 and _poly_gap((b['e'], b['n']), g) == 0 for g in _GROUNDS):
            continue
        th = math.radians(b['bearing_deg'])
        de, dn = p[0] - b['e'], p[1] - b['n']
        u, v = de * math.cos(th) - dn * math.sin(th), de * math.sin(th) + dn * math.cos(th)
        best = min(best, math.hypot(max(0, abs(u) - b['width_m'] / 2), max(0, abs(v) - b['depth_m'] / 2)))
    return best


def _clear_of_cast(p, cast):
    """T-3814: metres from p to the nearest castmate's mark or the lines they walk."""
    best = 1e9
    for c in cast:
        cur = c['at']
        best = min(best, math.hypot(p[0] - cur[0], p[1] - cur[1]))
        for b in c.get('beats', []):
            for q in b.get('walk', []):
                dx, dy = q[0] - cur[0], q[1] - cur[1]
                t = max(0, min(1, ((p[0] - cur[0]) * dx + (p[1] - cur[1]) * dy) / ((dx * dx + dy * dy) or 1)))
                best = min(best, math.hypot(p[0] - cur[0] - t * dx, p[1] - cur[1] - t * dy))
                cur = q
    return best


def _way_clear(pts, least=0.4, step=0.25):
    """T-4171: every point along the straight legs between `pts` stands `least` m clear of a building
    (tools/check_stage_walls.py samples a walk every 0.25 m and refuses 0.3 m inside)."""
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        n = max(1, int(math.hypot(x1 - x0, y1 - y0) / step))
        if any(clearance((x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n)) < least for k in range(n + 1)):
            return False
    return True


def in_the_open(aid, a, b, least=1.5):
    """The farthest distance out to `a` along the stand's line (at offset b) that stands clear of the
    context's buildings: no figure is put inside one (the landmarks themselves arrive later)."""
    while a > 3 and clearance(mark(aid, a, b)) < least:
        a -= 1
    return a


def crowd(aid, watchers, fleers, seed, clear_way=False):
    """Watchers stand about the stand, looking at the landmark; fleers come away from it past the
    stand and on behind. Deterministic from `seed`; every figure is unnamed."""
    _, target, _, _, L = frame(aid)
    cast, k = [], seed
    # The stop's view looks down the line from the stand to the landmark, and a phone held upright
    # sees about 20 degrees either side of it: the watchers stand 10-25 m out and near the line,
    # their backs to you, and the people getting away come down it toward you and past.
    # T-3814: a watcher may hold what they carried out (a 4th item: a GOODS kind, stage-props.js),
    # and a fleer carries one (an 8th); a 5th/9th item 'd' leaves that figure to the desktop tiers.
    watchers = [(in_the_open(aid, 10 + a, b * 0.45), b * 0.45, who, *more) for a, b, who, *more in watchers]
    fleers = [(in_the_open(aid, min(a0, L - 6), b0 * 0.35), b0 * 0.35, -4.0, b1 * 0.3, t, pace, who, *more) for a0, b0, a1, b1, t, pace, who, *more in fleers]

    def extras(entry, more):
        if more and more[0]: entry['carry'] = more[0]
        if len(more) > 1 and more[1] == 'd': entry['tier'] = 'desktop'
        return entry
    for i, (a, b, who, *more) in enumerate(watchers):
        dress = {'m': MEN, 'w': WOMEN, 'c': CHILDREN}[who][(k + i) % len({'m': MEN, 'w': WOMEN, 'c': CHILDREN}[who])]
        role = {'m': 'A man watching', 'w': 'A woman watching', 'c': 'A child watching'}[who]
        entry = {'extra': f'{aid}_watch_{i}', 'dress': dress, 'name': f'{role} (unnamed)', 'at': mark(aid, a, b), 'heading': hd(mark(aid, a, b), target)}
        if dress == 'anonymous_working_driver_1904':
            # T-3553 (L-wear-3553): the bronze watchers wear the 1904 working man's short coat and
            # cap, laid over the working man's body, not the driver's dress.
            entry['dress'], entry['wear'] = 'glessner_john_j_1904', 'working_coat_1904'
        cast.append(extras(entry, more))
    for i, (a0, b0, a1, b1, t, pace, who, *more) in enumerate(fleers):
        pool = {'m': MEN, 'w': WOMEN, 'c': CHILDREN}[who]
        dress = pool[(k + 2 * i + 1) % len(pool)]
        role = {'m': 'A man getting away', 'w': 'A woman getting away', 'c': 'A child getting away'}[who]
        if clearance(mark(aid, a1, b1)) < 1.5:
            b1 = 0.0
        # T-4171 (`clear_way`): the way down past the stand is open ground too, not only where they
        # start (since T-4117 drew a house by the O'Leary lot, the oleary-barn fleers started beyond the
        # cottages and walked through them): start nearer the stand until the whole way is clear. The
        # other stops' fleers come out of their landmark's doors, and keep their ways.
        way = lambda a: [mark(aid, a, b0), mark(aid, (a + a1) / 2, (b0 + b1) / 2 + (1.5 if i % 2 else -1.5)), mark(aid, a1, b1)]
        while clear_way and a0 > 3 and not _way_clear(way(a0)):
            a0 -= 1
        start, mid, end = way(a0)
        cast.append(extras({'extra': f'{aid}_flee_{i}', 'dress': dress, 'name': f'{role} (unnamed)', 'at': start, 'heading': hd(start, end),
                            'beats': [{'t': t, 'walk': [mid, end], 'pace': pace}]}, more))
    return cast


def north_up_state(cast):
    """T-3869: the North Side stop's words say the first of them "start away north up State Street";
    the crowd() fleers came down the stand's line toward the river instead. Here they come out of
    the houses east along Kinzie Street's south walk, go west to the corner and turn north up State
    Street's east roadway edge, crossing the view from right to left and leaving it going north.
    Only the fleers of this stop are re-routed; the watchers and every other stop are crowd()'s."""
    out = []
    flee = [c for c in cast if '_flee_' in c['extra']]
    for i, c in enumerate(flee):
        start = [round(868.0 + 7.5 * i, 2), round(266.6 + (0.9 if i % 2 else -0.9), 2)]
        corner = [round(834.2 + (0.8 if i % 2 else -0.8), 2), round(270.0 + 0.6 * i, 2)]
        end = [round(834.8 + (0.8 if i % 2 else -0.8), 2), round(338.0 + 4.0 * i, 2)]
        for p in (start, corner, end):
            assert clearance(p) >= 1.5, (c['extra'], p, round(clearance(p), 2))
        beat = dict(c['beats'][0])
        beat['walk'] = [corner, end]
        out.append(c | {'at': start, 'heading': hd(start, corner), 'beats': [beat]})
    rest = iter(out)
    return [next(rest) if '_flee_' in c['extra'] else c for c in cast]


# ── T-3814: the scenes round the goods ──────────────────────────────────────────────────────
# The owner, 2026-11-27: "crowds running around existing buildings carrying things or dumping things
# into wagons". What the accounts say people carried is the 'goods' claim; which of them carries
# what, and the wagons' places and loads, are the staging's reconstruction (L-1871-great-fire-jaunt).

def mattress(aid, at_a, at_b, t, pace='brisk', seed=0):
    """A sick man or woman "half concealed in a mattress doubled up and borne by two men" (Andreas
    p. 734): two bearers 2.45 m apart come down the line from the landmark past the stand, the one
    they carry lying between them. Starts `at_a` m out toward the landmark, `at_b` to the right.
    T-4171: 2.45 m, so each holds the 1.95 m mattress by its edges a hand's reach off his body
    (jaunt-stage.js HANDS bier_front / bier_rear), not with its ends in his back and chest."""
    _, target, _, _, L = frame(aid)
    a0 = in_the_open(aid, min(at_a, L - 6), at_b)
    lead, tail = mark(aid, a0 - 1.225, at_b), mark(aid, a0 + 1.225, at_b)
    end_lead, end_tail = mark(aid, -5.0, at_b * 0.6), mark(aid, -2.55, at_b * 0.6)
    away = hd(tail, lead)
    sick = WOMEN[seed % len(WOMEN)]
    return [
        {'extra': f'{aid}_mattress_lead', 'dress': MEN[(seed + 1) % len(MEN)], 'name': 'A man carrying a sick neighbour (unnamed)',
         'at': lead, 'heading': away, 'beats': [{'t': t, 'walk': [end_lead], 'pace': pace}]},
        {'extra': f'{aid}_mattress_tail', 'dress': MEN[(seed + 3) % len(MEN)], 'name': 'A man carrying a sick neighbour (unnamed)',
         'at': tail, 'heading': away, 'beats': [{'t': t, 'walk': [end_tail], 'pace': pace}]},
        {'extra': f'{aid}_mattress_sick', 'dress': sick, 'name': 'A sick woman carried in her mattress (unnamed)', 'bier': 'mattress',
         'at': mark(aid, a0, at_b), 'heading': away, 'pose': 'lie',
         'beats': [{'t': 0, 'borne': [f'{aid}_mattress_lead', f'{aid}_mattress_tail']}]},
    ]


def loaders(aid, door, kerb, kinds, t0=1.0, rounds=3, seed=0):
    """Men carrying goods out of a store's door to a wagon at the kerb, and back for more: each takes
    up a load at the door (a beat facing it), walks it to the wagon's side and puts it in (carry
    null), and goes back. `door` and `kerb` are marks (local ENU)."""
    cast = []
    for i, kind in enumerate(kinds):
        off = (i - (len(kinds) - 1) / 2) * 1.6
        d = [door[0], door[1] + off]
        k = [kerb[0], kerb[1] + off * 0.5]
        beats, t = [], t0 + i * 2.2
        start = list(d)
        for r in range(rounds):
            beats.append({'t': round(t, 1), 'carry': kind})
            beats.append({'t': round(t + 0.6, 1), 'walk': [k], 'pace': 'brisk'})
            dist = math.hypot(k[0] - d[0], k[1] - d[1])
            t += 0.6 + dist / 1.75 + 0.4
            beats.append({'t': round(t, 1), 'carry': None})
            beats.append({'t': round(t + 0.5, 1), 'walk': [d], 'pace': 'brisk', 'heading': hd(k, d)})
            t += 0.5 + dist / 1.75 + 1.4
        cast.append({'extra': f'{aid}_loader_{i}', 'dress': MEN[(seed + i * 2) % len(MEN)], 'name': 'A man loading a wagon (unnamed)',
                     'at': start, 'heading': hd(start, d), 'beats': beats, **({'tier': 'desktop'} if i >= 2 else {})})
    return cast


# ── T-3815: a runaway and the burning loads ─────────────────────────────────────────────────
# Horace White: "a horse came tearing down the avenue, with the wreck of a buggy at his heels ... he
# made his way, by some means, through the crowd, and disappeared, without doing any injury that I
# could see. This was the only runaway I saw" (Andreas II p. 730). Alexander Frear, hurrying along
# toward the St. James Hotel: "a runaway truck"; "Loads of goods passed us, repeatedly, that were
# burning on the trucks" (p. 736). One runaway, at the Court House stop on Washington Street, which
# Frear went along; loads alight going by there and at the Sherman House. Nobody is struck: the
# people in the street get out of the way (White's "by some means, through the crowd"). Which team,
# its lane, its pace and the moment are the staging's (L-1871-great-fire-jaunt).

PACE = {'walk': 1.3, 'brisk': 1.75, 'hurry': 2.2, 'slow': 0.9, 'jog': 2.6, 'run': 3.6, 'flee': 4.5, 'sprint': 5.6}
# The farm-box team's ground (data/transport/driven/loops.json envelope_local_xz_m: x across, z ahead
# of the vehicle root), the stage's teams all being that wagon in 1871.
TEAM_BOX = (-1.21, -1.86, 1.75, 5.1)
GIVE_WAY_M = 2.0     # nobody stands nearer a moving team than this


def at_time(c, t):
    """Where castmate (or team) `c` stands `t` s into the stage: jaunt-stage.js castAt, its ground only."""
    e, n = c['at']
    h = c.get('heading', 0.0)
    for b in sorted(c.get('beats', []), key=lambda b: b['t']):
        if b['t'] > t: break
        if 'walk' in b:
            sp = b.get('pace', 'walk')
            sp = sp if isinstance(sp, (int, float)) else PACE[sp]
            left, cur = (t - b['t']) * sp, (e, n)
            for q in b['walk']:
                L = math.hypot(q[0] - cur[0], q[1] - cur[1])
                if L > 1e-9: h = hd(cur, q)
                if left >= L: cur, left = (q[0], q[1]), left - L; continue
                cur, left = (cur[0] + (q[0] - cur[0]) * left / L, cur[1] + (q[1] - cur[1]) * left / L), 0; break
            e, n = cur
        elif 'heading' in b: h = b['heading']
    return e, n, h


def team_gap(p, pose):
    """Metres from p to a team's ground standing at `pose` (e, n, heading)."""
    e, n, h = pose
    yaw = math.pi - math.radians(h)
    de, dn = p[0] - e, p[1] - n
    x, z = math.cos(yaw) * de + math.sin(yaw) * dn, math.sin(yaw) * de - math.cos(yaw) * dn
    x0, z0, x1, z1 = TEAM_BOX
    return math.hypot(max(x0 - x, 0, x - x1), max(z0 - z, 0, z - z1))


def stage_end(cast, teams):
    end = 0.0
    for c in cast + teams:
        for b in c.get('beats', []):
            end = max(end, b['t'])
    return end + 60.0


def give_way(cast, teams, target):
    """Everyone in a team's way steps out of it, to the nearer side of its line, a moment before it
    comes, and after it has gone by goes on as before (a watcher back to the spot and the landmark,
    one getting away on to where they were going)."""
    end = stage_end(cast, teams)
    for c in cast:
        for _ in range(4):
            hit = None
            t = 0.0
            while t < end and hit is None:
                p = at_time(c, t)
                for w in teams:
                    q, q2 = at_time(w, t), at_time(w, t + 0.2)
                    if math.hypot(q2[0] - q[0], q2[1] - q[1]) > 0.05 and team_gap(p, q) < GIVE_WAY_M + 0.5:
                        hit = (t, w); break
                t += 0.1
            if hit is None: break
            t, w = hit
            t0 = round(max(0.0, t - 1.6), 1)
            p = at_time(c, t0)
            e, n, h = at_time(w, t)
            f = (math.sin(math.radians(h)), math.cos(math.radians(h)))
            side = (p[0] - e) * f[1] - (p[1] - n) * f[0]
            r = (f[1], -f[0]) if side >= 0 else (-f[1], f[0])
            along = (p[0] - e) * f[0] + (p[1] - n) * f[1]
            back_t = round(t0 + 1.6 + 4.5, 1)

            def clear_for(q):
                # Out of every team's way while it stands aside (not into the other lane), and on open ground.
                if clearance(q) < 0.8: return False
                tt = t0
                while tt < back_t + 2.0:
                    for x in teams:
                        a, a2 = at_time(x, tt), at_time(x, tt + 0.2)
                        if math.hypot(a2[0] - a[0], a2[1] - a[1]) > 0.05 and team_gap(q, a) < GIVE_WAY_M + 0.5: return False
                    tt += 0.2
                return True
            aside = None
            for sgn in (1, -1):
                for off in (5.0, 6.0, 7.0, 8.0, 9.0, 10.0, 11.0, 12.0, 13.0):
                    q = [round(e + along * f[0] + sgn * off * r[0], 2), round(n + along * f[1] + sgn * off * r[1], 2)]
                    if clear_for(q): aside = q; break
                if aside: break
            assert aside, (c.get('extra'), w['team'], t)
            beats = [b for b in c.get('beats', []) if b['t'] < t0]
            later = [b for b in c.get('beats', []) if b['t'] >= t0]
            beats.append({'t': t0, 'walk': [aside], 'pace': 'run', 'heading': hd(aside, [e, n])})
            walks = [b for b in c.get('beats', []) if 'walk' in b]
            if walks:
                last = walks[-1]
                rest = {'t': back_t, 'walk': [last['walk'][-1]], 'pace': last.get('pace', 'walk')}
                if 'heading' in last: rest['heading'] = last['heading']
            else:
                rest = {'t': back_t, 'walk': [c['at']], 'pace': 'brisk', 'heading': hd(c['at'], target)}
            beats.append(rest)
            beats += [dict(b, t=max(b['t'], back_t + 0.1)) for b in later if 'walk' not in b and not ({'carry', 'show', 'hide'} & set(b))]
            beats += [b for b in later if {'carry', 'show', 'hide'} & set(b)]
            c['beats'] = sorted(beats, key=lambda b: b['t'])
    for c in cast:
        t = 0.0
        while t < end:
            p = at_time(c, t)
            for w in teams:
                q, q2 = at_time(w, t), at_time(w, t + 0.2)
                if math.hypot(q2[0] - q[0], q2[1] - q[1]) > 0.05:
                    assert team_gap(p, q) >= GIVE_WAY_M, (c.get('extra') or c.get('person'), w['team'], round(t, 1), round(team_gap(p, q), 2))
            t += 0.1
    return cast


def runaway(team, start, end, heading, t, loose=None):
    """A team that has got away from its teamster: off at a canter, then a bolting gallop (9.5 m/s,
    past the gallop's band, horse-rig.js GALLOP_FULL_M_S) down the street to `end`."""
    f = (math.sin(math.radians(heading)), math.cos(math.radians(heading)))
    kick = [round(start[0] + 12 * f[0], 2), round(start[1] + 12 * f[1], 2)]
    return {'team': team, 'at': start, 'heading': heading, 'loose': loose if loose is not None else t,
            'beats': [{'t': t, 'walk': [kick], 'pace': 4.5}, {'t': round(t + 12 / 4.5 + 0.1, 1), 'walk': [end], 'pace': 9.5}]}


def burning_load(team, start, end, heading, t, load='load_household', pace=3.2):
    """A wagon whose load is alight, its team trotting on with it (Frear's "burning on the trucks")."""
    return {'team': team, 'at': start, 'heading': heading, 'load': load, 'burning': True,
            'beats': [{'t': t, 'walk': [end], 'pace': pace}]}


# ── T-3830: the Little Giant at the barn ────────────────────────────────────────────────────
# Andreas II p. 711: William Musham, foreman of the "Little Giant" No. 6 (its house at Maxwell and
# Canal), had a still alarm, and "in two and a half minutes the engine was in position at the
# corner of DeKoven and Jefferson streets. With John Campion, assistant, they laid a line through
# Patrick O'Leary's lot ... A second line was quickly laid from the same engine"; "one man could not
# hold the pipe"; Campion: "no one but Foreman Musham and himself to do the pipe-work", and "The men
# were obliged to call for such aid as could be obtained, in carrying and holding their hose and
# pipes." Here the engine comes up Jefferson Street at a gallop with its hose carriage behind,
# swings into DeKoven Street and stands at the corner on the plug (the claim 'little-giant': "took
# the plug at DeKoven and Jefferson streets"); Musham and Campion jump down and run the two lines
# east along the street and up the passage beside the cottage, one round into the yard behind it
# and one along the back of the lots to the barn's east side; two neighbours come and take hold of
# the hose behind them. The scene runs its twenty minutes (9:15 to about 9:35) in under a minute,
# and the engine's make, the teams, the crew's places, the hose's ways and the neighbours are the
# staging's (L-1871-firemen-3830).
GIANT = 'hay_wagon_dekoven_1871'             # the town team the stage dresses as the steamer (milk_wagon_dekoven_1871's
                                            # own round fails the hoof-support check, so it is never built)
GIANT_HOSE = 'express_wagon_state_madison_1871'  # ... and as its hose carriage (at the State Street stop at eight next morning)
GIANT_AT, GIANT_HEADING = [-358.0, -1968.6], 90.0
GIANT_WAY = [[-367.8, -1982.0], [-364.0, -1971.0], GIANT_AT]
HOSE_CART_AT = [-367.9, -1985.5]
GIANT_PACE = 4.5                            # a trot pressed to a gallop (m/s), under the stage's 6
JUMP = 10.5                                 # Musham and Campion jump down (s)
# The two lines: from the engine's gates on the ground, east along the street's north side and up
# the passage east of the cottage ("through the O'Leary lot, or the one adjoining it", Campion),
# then north along the backs of the lots: Campion's to the barn's east side, Musham's on round into
# the alley behind it. Open ground (drawn_clearance) all the way.
# T-4171: since T-4117 (#2809) the 1871 town draws a house (context1871_core_0058_000_n_07) in the old
# passage east of the cottage, so both lines now go up the passage west of it, through the O'Leary
# lot ("through the O'Leary lot, or the one adjoining it", Campion): Campion's into the yard between
# the cottages to the barn's south side, Musham's on north into the alley behind the barn.
LINE_1 = [[-358.6, -1966.9], [-356.8, -1960.6], [-325.6, -1959.9], [-324.0, -1957.0], [-324.0, -1946.0],
          [-324.0, -1923.2], [-322.0, -1921.2], [-311.6, -1921.3]]
LINE_2 = [[-358.4, -1970.0], [-361.3, -1970.2], [-361.3, -1962.4], [-326.6, -1961.4], [-323.3, -1958.0],
          [-323.3, -1946.0], [-323.3, -1937.2], [-321.2, -1935.6], [-319.6, -1933.4]]
AIM_1 = {'e': -318.6, 'n': -1925.5, 'y': 3.2}
AIM_2 = {'e': -317.2, 'n': -1927.4, 'y': 2.8}
FIREMAN = 'anonymous_working_driver_1904'


@functools.lru_cache(maxsize=None)
def little_giant():
    """The Little Giant at the corner, its hose carriage, its crew and the two lines: (cast, teams,
    hoses, suction, props)."""
    for p in LINE_1 + LINE_2:
        assert drawn_clearance(p) >= 0.25, ('hose', p, round(drawn_clearance(p), 2))
    L = lambda way: sum(math.hypot(q[0] - p[0], q[1] - p[1]) for p, q in zip(way, way[1:]))
    start = [-367.3, -2004.0]
    run_s = L([start] + GIANT_WAY) / GIANT_PACE
    cart_start = [-367.1, -2022.0]
    cart_t = round(1.0 + 18.0 / GIANT_PACE, 1)
    arrive = round(1.0 + run_s, 1)
    teams = [
        {'team': GIANT, 'at': start, 'heading': 0.0, 'body': 'steamer', 'working': round(arrive + 6.0, 1),
         'beats': [{'t': 1.0, 'walk': GIANT_WAY, 'pace': GIANT_PACE, 'heading': GIANT_HEADING}]},
        {'team': GIANT_HOSE, 'at': cart_start, 'heading': 0.0, 'body': 'hose_carriage',
         'beats': [{'t': cart_t, 'walk': [HOSE_CART_AT], 'pace': GIANT_PACE, 'heading': 0.0}]},
    ]
    about = 'The engine\'s {}: unnamed; his place on the engine is reconstructed.'
    crew = lambda key, name, **kw: {'extra': f'fire_little_giant_{key}', 'dress': FIREMAN, 'wear': 'fireman_1871', 'name': name, **kw}
    jump = JUMP
    # Musham off the back step, Campion off the box; each to his gate, takes up the pipe, and runs the line out.
    m_off, c_off = [-360.1, -1967.4], [-357.2, -1970.3]
    m_spot, c_spot = LINE_1[-1], LINE_2[-1]
    m_run = round(jump + 0.9, 1)
    c_run = round(jump + 1.3, 1)
    cast = [
        crew('driver', 'The Little Giant\'s driver (unnamed)', about=about.format('driver'), at=GIANT_AT, heading=0.0,
             ride={'team': GIANT, 'seat': [0.2, 1.49, 1.16], 'heading': 0.0}),
        crew('engineer', 'The Little Giant\'s engineer (unnamed)', about='He keeps the fire and the steam; unnamed, his place on the engine is reconstructed.',
             at=GIANT_AT, heading=0.0, pose='stand', ride={'team': GIANT, 'seat': [0.22, 0.52, -1.66], 'heading': 0.0}),
        crew('hose_driver', 'The hose carriage\'s driver (unnamed)', about='He drives the company\'s hose carriage; unnamed, his place is reconstructed.',
             at=HOSE_CART_AT, heading=0.0, ride={'team': GIANT_HOSE, 'seat': [0.0, 1.59, 1.04], 'heading': 0.0}),
        {'extra': 'fire_little_giant_musham', 'dress': FIREMAN, 'wear': 'fireman_1871', 'look': 'faded', 'name': 'William Musham',
         'about': 'Foreman of the "Little Giant" No. 6, who laid the first line through the O\'Leary lot (Andreas, vol. 2, p. 711); his figure is reconstructed.',
         'at': m_off, 'heading': 0.0, 'pose': 'stand', 'ride': {'team': GIANT, 'seat': [-0.22, 0.52, -1.66], 'heading': 0.0, 'until': jump},
         'beats': [{'t': jump, 'place': m_off, 'heading': hd(m_off, LINE_1[0])},
                   {'t': round(jump + 0.2, 1), 'walk': [LINE_1[0]], 'pace': 'run'},
                   {'t': m_run, 'hands': 'pipe', 'walk': LINE_1[1:], 'pace': 'flee', 'heading': hd(m_spot, [AIM_1['e'], AIM_1['n']])}]},
        {'extra': 'fire_little_giant_campion', 'dress': FIREMAN, 'wear': 'fireman_1871', 'name': 'John Campion',
         'about': 'Assistant foreman of the "Little Giant" No. 6, who with Musham did "the pipe-work" (Andreas, vol. 2, p. 711); his figure is reconstructed.',
         'at': c_off, 'heading': 0.0, 'pose': 'sit', 'ride': {'team': GIANT, 'seat': [-0.2, 1.49, 1.16], 'heading': 0.0, 'until': jump},
         'beats': [{'t': jump, 'place': c_off, 'heading': hd(c_off, LINE_2[0])},
                   {'t': round(jump + 0.2, 1), 'walk': [LINE_2[0]], 'pace': 'run'},
                   {'t': c_run, 'hands': 'pipe', 'walk': LINE_2[1:], 'pace': 'flee', 'heading': hd(c_spot, [AIM_2['e'], AIM_2['n']])}]},
    ]
    def reach_t(c):
        t = 0.0
        while t < 120:
            if at_time(c, t)[:2] == tuple(c['beats'][-1]['walk'][-1]): return t
            t += 0.1
        raise AssertionError(c['extra'])
    m_at, c_at = reach_t(cast[3]), reach_t(cast[4])
    # Two neighbours from the sidewalk take hold of the hose behind the pipemen ("such aid as could be obtained").
    holders = []
    for i, (home, line, mouth, ahead, at_s) in enumerate([([-305.6, -1957.6], LINE_1, 3, m_spot, m_at), ([-304.2, -1958.2], LINE_2, 4, c_spot, c_at)]):
        # (Each comes up the passage after the pipeman and stands on his line behind him.)
        a, b = line[-2], line[-1]
        d = math.hypot(b[0] - a[0], b[1] - a[1])
        hold = [round(b[0] - (b[0] - a[0]) * 1.7 / d, 2), round(b[1] - (b[1] - a[1]) * 1.7 / d, 2)]
        way = [p for p in line[mouth:-1]] + [hold]
        # Off after him once he is past them up the passage, there a few seconds after he is.
        pc = cast[3 + i]
        t_mouth = next(t / 10 for t in range(0, 1200) if math.hypot(at_time(pc, t / 10)[0] - line[mouth][0], at_time(pc, t / 10)[1] - line[mouth][1]) < 0.3)
        run = sum(math.hypot(q[0] - p[0], q[1] - p[1]) for p, q in zip([home] + way, way)) / PACE['run']
        go = round(max(t_mouth + 1.0, at_s + 2.5 - run), 1)
        holders.append({'extra': f'fire_oleary_neighbour_hose_{i}', 'dress': ['peck_philip_1835', 'mahoney_patrick_1835'][i],
                        'name': 'A neighbour holding the hose (unnamed)',
                        'about': 'One of the men the firemen called on "in carrying and holding their hose and pipes" (Andreas, vol. 2, p. 711).',
                        'at': home, 'heading': hd(home, frame('fire_oleary_barn')[1]),
                        'beats': [{'t': go, 'walk': way, 'pace': 'run', 'heading': hd(hold, ahead)},
                                  {'t': round(go + 0.2 + sum(math.hypot(q[0] - p[0], q[1] - p[1]) for p, q in zip([home] + way, way)) / PACE['run'] + 0.6, 1), 'hands': 'line'}]})
        for p in [home] + way:
            assert drawn_clearance(p) >= 0.25, ('holder', i, p, round(drawn_clearance(p), 2))
    cast += holders
    stream_1, stream_2 = round(m_at + 1.0, 1), round(c_at + 1.0, 1)
    hoses = [{'team': GIANT, 'side': 'l', 'path': LINE_1, 'pipe': 'fire_little_giant_musham', 'holders': ['fire_oleary_neighbour_hose_0'],
              'aim': AIM_1, 'stream': stream_1},
             {'team': GIANT, 'side': 'r', 'path': LINE_2, 'pipe': 'fire_little_giant_campion', 'holders': ['fire_oleary_neighbour_hose_1'],
              'aim': AIM_2, 'stream': stream_2}]
    plug = [-355.6, -1972.9]
    suction = [{'team': GIANT, 'side': 'r', 'to': {'e': plug[0], 'n': plug[1]}, 'from': round(arrive + 2.0, 1)}]
    props = [{'kind': 'hydrant', 'at': plug, 'heading': 0.0}]
    return cast, teams, hoses, suction, props


# ── T-3830: the "Chicago" No. 5 at Forquer and Jefferson (free roam's scene there) ─────────────
# The owner, 2026-12-04, asked where Forquer Street was and chose to have it drawn and No. 5 put at
# its plug. Andreas II p. 712 (claims.py 'chicago-no5'): No. 5 came "through Taylor to Jefferson",
# the hose-truck first, the engine "soon after", and was "attached to the plug at the corner of
# Forquer and Jefferson"; "Hose was strung to a point on Taylor east of Jefferson", where the
# pipemen "stood about one hundred feet east of Jefferson, on the south side of Taylor"; then the
# engine "became disabled", Schimmels "ran to the machine", and "The men tore up the sidewalk and
# took boards from the fence near by to use as quick fuel and when the engine was once more
# running, the supply of coal gave out." Schimmels had it working "by 9:35", so the scene plays at
# 21:35 in free roam (fire-scenes.js roamScenes), not as a stop of the jaunt: the barn stop's
# Little Giant "battled alone" for thirty minutes. The engine leads up Jefferson from Taylor and
# the hose carriage follows (the account has the truck first), the crew's places, the line's way,
# the sidewalk and the timings are the staging's (L-1871-firemen-3830); the same two town teams as
# the barn's (never both at once: free roam plays one stop scene at a time).
NO5 = GIANT
NO5_HOSE = GIANT_HOSE
NO5_AT = [-370.6, -1806.0]            # on Jefferson, its horses at Forquer Street's south walk
NO5_HOSE_AT = [-370.6, -1821.0]
NO5_PLUG = [-366.6, -1803.0]          # the corner of Forquer and Jefferson (the south-east one)
NO5_LINE = [[-369.9, -1806.6], [-366.2, -1807.8], [-366.2, -1876.0], [-362.0, -1889.0], [-344.5, -1890.0]]
NO5_AIM = {'e': -344.0, 'n': -1912.0, 'y': 3.0}     # the fronts on Taylor's south side, burning
NO5_STAND = [-363.0, -1872.0]         # where free roam plays it from (Taylor and Jefferson)
NO5_WORKING = [[21.0, 60.0], [124.0, 152.0]]   # steam; disabled; going again; the coal gone


@functools.lru_cache(maxsize=None)
def chicago_no5():
    """No. 5's scene: (cast, teams, hoses, suction, props)."""
    for p in NO5_LINE[1:]:
        assert drawn_clearance(p) >= 0.25, ('no5 line', p, round(drawn_clearance(p), 2))
    pace = GIANT_PACE
    e_start, c_start = [-371.0, -1872.0], [-371.0, -1884.5]
    arrive = round(1.0 + math.hypot(NO5_AT[0] - e_start[0], NO5_AT[1] - e_start[1]) / pace, 1)
    c_go = 2.6
    c_arrive = round(c_go + math.hypot(NO5_HOSE_AT[0] - c_start[0], NO5_HOSE_AT[1] - c_start[1]) / pace, 1)
    teams = [
        {'team': NO5, 'at': e_start, 'heading': 0.0, 'body': 'steamer', 'working': NO5_WORKING,
         'beats': [{'t': 1.0, 'walk': [NO5_AT], 'pace': pace, 'heading': 0.0}]},
        {'team': NO5_HOSE, 'at': c_start, 'heading': 0.0, 'body': 'hose_carriage',
         'beats': [{'t': c_go, 'walk': [NO5_HOSE_AT], 'pace': pace, 'heading': 0.0}]},
    ]
    crew = lambda key, name, about, **kw: {'extra': f'fire_no5_{key}', 'dress': FIREMAN, 'wear': 'fireman_1871', 'name': name, 'about': about, **kw}
    a712 = '(Andreas, vol. 2, p. 712); his figure and his place are reconstructed.'
    # The fireman (the stoker) and Schimmels off the engine, Kenyon and Conway off the hose carriage.
    jump, c_jump = round(arrive + 0.8, 1), round(c_arrive + 0.8, 1)
    back = [-371.3, -1808.9]          # behind the engine, at the firebox door
    stoke = [-369.9, -1809.4]
    k_off, w_off = [-368.4, -1823.2], [-372.6, -1823.2]   # off the hose carriage's two rear steps
    plen = lambda pts: sum(math.hypot(q[0] - p[0], q[1] - p[1]) for p, q in zip(pts, pts[1:]))
    line_start = NO5_LINE[0]
    k_way = [[-366.4, -1822.0], [-366.4, -1810.0], line_start]
    k_take = round(c_jump + 0.2 + plen([k_off] + k_way) / PACE['run'] + 0.3, 1)
    k_end = NO5_LINE[-1]
    a, b = NO5_LINE[-2], NO5_LINE[-1]
    d = math.hypot(b[0] - a[0], b[1] - a[1])
    hold = [round(b[0] - (b[0] - a[0]) * 1.7 / d, 2), round(b[1] - (b[1] - a[1]) * 1.7 / d, 2)]
    corner = [-363.4, -1878.6]        # Schimmels at the north-east corner of Taylor and Jefferson
    walk_a, walk_b = [-382.3, -1814.0], [-382.3, -1818.5]   # Jefferson's west walk, torn up
    cast = [
        crew('driver', 'No. 5\'s driver (unnamed)', 'He drives the "Chicago" No. 5; unnamed, his place on the engine is reconstructed.',
             at=e_start, heading=0.0, ride={'team': NO5, 'seat': [0.2, 1.49, 1.16], 'heading': 0.0}),
        crew('coleman', 'Henry V. Coleman', 'Engineer of the "Chicago" No. 5, who put the engine in repair when it broke down ' + a712,
             at=e_start, heading=0.0, pose='stand', ride={'team': NO5, 'seat': [0.22, 0.52, -1.66], 'heading': 0.0}),
        crew('stoker', 'No. 5\'s fireman (unnamed)', 'The engine\'s fireman, found "drawing the fire from the box" when it broke down ' + a712,
             at=back, heading=0.0, pose='stand', ride={'team': NO5, 'seat': [-0.22, 0.52, -1.66], 'heading': 0.0, 'until': jump},
             beats=[{'t': jump, 'place': stoke, 'heading': 0.0}]),
        crew('schimmels', 'Christian Schimmels', 'Foreman of the "Chicago" No. 5, who "ran to the machine" when it broke down ' + a712,
             at=[-372.4, -1806.3], heading=0.0, pose='sit', ride={'team': NO5, 'seat': [-0.2, 1.49, 1.16], 'heading': 0.0, 'until': jump},
             beats=[{'t': jump, 'place': [-372.6, -1806.0], 'heading': hd([-372.6, -1806.0], corner)},
                    {'t': round(jump + 0.2, 1), 'walk': [[-374.5, -1812.0], [-374.5, -1830.0], corner], 'pace': 'run', 'heading': hd(corner, [NO5_AIM['e'], NO5_AIM['n']])}]),
        crew('hose_driver', 'No. 5\'s hose carriage driver (unnamed)', 'He drives the company\'s hose carriage; unnamed, his place is reconstructed.',
             at=c_start, heading=0.0, ride={'team': NO5_HOSE, 'seat': [0.0, 1.59, 1.04], 'heading': 0.0}),
        crew('kenyon', 'David B. Kenyon', 'Of the "Chicago" No. 5, who "rode on the hose-truck" and strung the hose to Taylor Street ' + a712,
             at=k_off, heading=0.0, pose='stand', ride={'team': NO5_HOSE, 'seat': [-0.34, 0.5, -1.62], 'heading': 0.0, 'until': c_jump},
             beats=[{'t': c_jump, 'place': k_off, 'heading': hd(k_off, k_way[0])},
                    {'t': round(c_jump + 0.2, 1), 'walk': k_way, 'pace': 'run'},
                    {'t': k_take, 'hands': 'pipe', 'walk': NO5_LINE[1:], 'pace': 'flee', 'heading': hd(k_end, [NO5_AIM['e'], NO5_AIM['n']])}]),
        crew('conway', 'Michael W. Conway', 'Of the "Chicago" No. 5, who left his sore eyes at home and "went to the spot" ' + a712,
             at=w_off, heading=0.0, pose='stand', ride={'team': NO5_HOSE, 'seat': [0.34, 0.5, -1.62], 'heading': 0.0, 'until': c_jump},
             beats=[]),
    ]
    k = cast[5]
    def reach_t(c, p, after=0.0):
        t = after
        while t < 200:
            q = at_time(c, t)
            if math.hypot(q[0] - p[0], q[1] - p[1]) < 0.3: return t
            t += 0.1
        raise AssertionError((c['extra'], p))
    k_at = reach_t(k, k_end, k_take)
    # Conway after him down the line, to stand on it behind the pipe.
    way = NO5_LINE[2:-1] + [hold]
    t_mouth = reach_t(k, NO5_LINE[2], k_take)
    go = round(t_mouth + 1.0, 1)
    w_wait = [-364.4, -1826.0]   # on the east walk, off the line's way until Kenyon has passed
    run = plen([w_wait] + way) / PACE['run']
    cast[6]['beats'] = [{'t': c_jump, 'place': w_off, 'heading': 180.0},
                        {'t': round(c_jump + 0.2, 1), 'walk': [[-372.6, -1825.4], w_wait], 'pace': 'walk', 'heading': 0.0},
                        {'t': go, 'walk': way, 'pace': 'run', 'heading': hd(hold, k_end)},
                        {'t': round(go + run + 0.6, 1), 'hands': 'line'}]
    # The breakdown: Schimmels runs back to the engine; he and the fireman tear up the west walk's
    # boards and feed them in, two loads each; the engine goes again, and stops when the coal is out.
    down, again = NO5_WORKING[0][1], NO5_WORKING[1][0]
    s = cast[3]
    s_back = [-371.9, -1810.6]
    s_way = [[-374.5, -1830.0], [-374.5, -1812.0], s_back]
    s['beats'].append({'t': round(down + 1.0, 1), 'walk': s_way, 'pace': 'run', 'heading': 0.0})
    t = round(down + 1.0 + plen([corner] + s_way) / PACE['run'] + 1.5, 1)
    for who, spot, home in ((s, walk_a, s_back), (cast[2], walk_b, stoke)):
        tt = t if who is s else round(t + 1.0, 1)
        for r in range(2):
            dist = math.hypot(spot[0] - home[0], spot[1] - home[1])
            who['beats'].append({'t': tt, 'walk': [spot], 'pace': 'hurry', 'heading': 270.0})
            tt = round(tt + dist / PACE['hurry'] + 1.6, 1)
            who['beats'].append({'t': tt, 'carry': 'boards'})
            who['beats'].append({'t': round(tt + 0.5, 1), 'walk': [home], 'pace': 'brisk', 'heading': 0.0})
            tt = round(tt + 0.5 + dist / PACE['brisk'] + 0.6, 1)
            who['beats'].append({'t': tt, 'carry': None})
            tt = round(tt + 0.8, 1)
        assert tt <= again + 0.5, (who['extra'], tt, again)
    for c in cast:
        for p in [c['at']] + [q for bt in c.get('beats', []) for q in bt.get('walk', []) + ([bt['place']] if 'place' in bt else [])]:
            assert drawn_clearance(p) >= 0.25, (c['extra'], p, round(drawn_clearance(p), 2))
    # Two neighbours at the Taylor corner, watching the engine come and the stream go on the houses.
    target = [NO5_AIM['e'], NO5_AIM['n']]
    cast += [{'extra': 'fire_no5_neighbour_0', 'dress': MEN[1], 'name': 'A neighbour watching (unnamed)', 'tier': 'desktop',
              'about': 'One of the people of the blocks round the fire; unnamed, reconstructed.',
              'at': [-384.6, -1876.4], 'heading': hd([-384.6, -1876.4], target)},
             {'extra': 'fire_no5_neighbour_1', 'dress': WOMEN[0], 'name': 'A neighbour watching (unnamed)', 'tier': 'desktop',
              'about': 'One of the people of the blocks round the fire; unnamed, reconstructed.',
              'at': [-386.2, -1877.6], 'heading': hd([-386.2, -1877.6], target)}]
    hoses = [{'team': NO5, 'side': 'r', 'path': NO5_LINE, 'pipe': 'fire_no5_kenyon', 'holders': ['fire_no5_conway'],
              'aim': NO5_AIM, 'stream': round(k_at + 1.0, 1)}]
    suction = [{'team': NO5, 'side': 'r', 'to': {'e': NO5_PLUG[0], 'n': NO5_PLUG[1]}, 'from': round(arrive + 2.0, 1)}]
    props = [{'kind': 'hydrant', 'at': NO5_PLUG, 'heading': 0.0}]
    return cast, teams, hoses, suction, props


ROAM_PATH = ROOT / 'data/fire/1871_scenes.json'


def roam_doc():
    """T-3830: free roam's own fire scenes, played where and when they stood (fire-scenes.js
    roamScenes): not stops of the jaunt."""
    cast, teams, hoses, suction, props = chicago_no5()
    for pr in props:
        gap = _clear_of_cast(pr['at'], cast)
        assert gap >= 1.2, ('no5', pr['kind'], round(gap, 2))
    staging = C.staging(TITLE)
    ev = ['chicago-no5', 'wind']
    return {
        '_doc': 'Generated by docs/RESEARCH/jaunt-great-fire-3691/build.py (T-3830). Free roam on the night of the Great Fire plays '
                'each scene here when the visitor is near its stand in its hour (renderers/web/js/fire-scenes.js roamScenes), the '
                'way it plays the jaunt\'s stops; its stage is a jaunt stage (renderers/web/js/jaunt-stage.js).',
        'scene': '1871',
        'scenes': [{
            'id': 'chicago-no5', 'title': 'The "Chicago" No. 5 at Forquer and Jefferson', 'date': '1871-10-08', 'hour': '21:35',
            'stand': {'e': NO5_STAND[0], 'n': NO5_STAND[1]},
            'evidence': [({'id': cid} | staging[cid]) if cid in staging else ({'id': cid} | C.CLAIMS[cid]) for cid in ev],
            'stage': {'caption': 'The "Chicago" No. 5 takes the plug at Forquer and Jefferson and plays a stream on the houses burning on '
                                 'Taylor Street. Then the engine breaks down, and its men tear up the sidewalk for fuel.',
                      'liberty': 'L-1871-firemen-3830', 'cast': cast, 'teams': teams, 'hoses': hoses, 'suction': suction, 'props': props},
        }],
    }


def _seg_gap(p, way):
    best = 1e9
    for a, b in zip(way, way[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / ((dx * dx + dy * dy) or 1)))
        best = min(best, math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy))
    return best


def make_way_for_lines(cast, hoses, clear=1.3):
    """T-3830: whoever stands where the firemen run their lines steps aside onto the sidewalk east of
    the passage as the engine comes up, and stays there watching (the lines lie where they stood)."""
    target = frame('fire_oleary_barn')[1]
    spots = [[-303.6, -1957.1], [-302.2, -1957.5], [-300.8, -1957.0], [-299.4, -1957.6], [-298.0, -1957.1]]
    taken, out = [], []
    # From when the pipemen reach the passage on, nobody stands on a line.
    reach = JUMP + 0.2 + math.hypot(LINE_1[1][0] - LINE_1[0][0], LINE_1[1][1] - LINE_1[0][1]) / PACE['flee']
    reach += math.hypot(LINE_1[2][0] - LINE_1[1][0], LINE_1[2][1] - LINE_1[1][1]) / PACE['flee']
    on_line = lambda c, t0: any(min(_seg_gap(at_time(c, t)[:2], h['path']) for h in hoses) < clear for t in [t0 + 0.5 * k for k in range(160)])
    for c in cast:
        if not on_line(c, reach):
            out.append(c); continue
        to = next(q for q in spots if q not in taken and drawn_clearance(q) >= 0.6)
        taken.append(to)
        later = [b for b in c.get('beats', []) if b['t'] > JUMP - 1.0]
        assert not any('walk' in b for b in later), (c['extra'], 'walks onto a line after the engine comes')
        beats = [b for b in c.get('beats', []) if b['t'] <= JUMP - 1.0] + [{'t': round(JUMP - 1.0, 1), 'walk': [to], 'pace': 'brisk', 'heading': hd(to, target)}] + later
        out.append(c | {'beats': beats})
    return out


# ── T-3817: the scenes the accounts set at the stops ───────────────────────────────────────
# The Court House (Andreas II p. 725): Captain Hickey has the cells unlocked, "and in a moment the
# released prisoners, all bareheaded, many barefooted, rushed into the street ... A large truck,
# loaded with ready-made clothing, was passing the corner of Randolph Street at the time. In an
# instant the ex-prisoners swarmed upon it, emptied it of its contents". Here they come out along
# the Court House's south front, run across the square's lawn to Clark Street and up it to a truck
# stopped at the Randolph Street corner, take its load off between them and scatter north and east
# with it, away from the fire. Bareheaded (human-wear.js bareheaded_1871); their shoes are the
# figure's own. Which team, its make, where on the corner it stands, how many men and their ways
# are the staging's (L-1871-fire-night-3814).
CLOTHING_TRUCK = 'express_wagon_south_clark_1871'
TRUCK_AT, TRUCK_HEADING = [578.0, -292.0], 0.0


def prisoners(n=6, t0=2.0):
    """The released prisoners and the clothing truck they empty: (cast, team)."""
    # Where each takes hold, round the truck's tail and its kerb side (its ground: TEAM_BOX).
    grab = [[576.0, -295.2], [577.7, -295.4], [575.3, -293.0], [575.2, -290.6], [579.2, -295.3], [575.3, -288.2]]
    # Off with it: north across Randolph up Clark Street, or east along Randolph.
    away = [[[574.5, -262.0], [575.0, -214.0]], [[590.0, -261.0], [642.0, -257.5]], [[573.8, -262.0], [573.0, -224.0]],
            [[592.0, -262.5], [636.0, -258.5]], [[576.0, -262.0], [577.0, -232.0]], [[594.0, -260.5], [628.0, -259.0]]]
    cast, last = [], 0.0
    for i in range(n):
        start = [round(540.0 + 3.2 * i, 2), round(-351.2 - (0.8 if i % 2 else 0.0), 2)]
        way = [[569.0, round(-352.5 + 0.9 * (i % 3), 2)], [round(573.6 + 0.6 * (i % 2), 2), round(-330.0 - 1.5 * i, 2)], grab[i]]
        t = round(t0 + 1.1 * i, 1)
        L = sum(math.hypot(q[0] - p[0], q[1] - p[1]) for p, q in zip([start] + way, way))
        got = round(t + L / PACE['flee'] + 0.4, 1)
        last = max(last, got)
        for p in [start] + way + away[i]:
            assert drawn_clearance(p) >= 0.8, ('prisoner', i, p, round(drawn_clearance(p), 2))
        cast.append({'extra': f'fire_court_house_prisoner_{i}', 'dress': 'anonymous_working_driver_1904', 'wear': 'bareheaded_1871',
                     'name': 'A released prisoner (unnamed)', 'about': 'One of the prisoners let out of the Court House basement jail, "all bareheaded, many barefooted".',
                     'at': start, 'heading': hd(start, way[0]),
                     'beats': [{'t': t, 'walk': way, 'pace': 'flee'}, {'t': got, 'heading': hd(grab[i], TRUCK_AT), 'carry': 'bundle'},
                               {'t': round(got + 0.7, 1), 'walk': away[i], 'pace': 'run'}],
                     **({'tier': 'desktop'} if i >= 4 else {})})
    team = {'team': CLOTHING_TRUCK, 'at': TRUCK_AT, 'heading': TRUCK_HEADING, 'load': 'load_dry_goods', 'unload': round(last + 0.3, 1)}
    return cast, team


# Parmelee's stable (Andreas II p. 719; the owner, 2026-11-28: "the stable did not look like a stable
# and there were not many horses around if any"): "Messrs. J. W. Parmelee and J. E. Sullivan ... were
# at the stable, hoping to be able to prevent the destruction of the building. At half-past eleven
# ... the fire swept down upon them with such rapidity and terrific force as to compel them to flee
# for their lives." The two stand before its westmost carriage door on Jackson Street looking up at
# the roof, and then run for it across the corner and up Franklin Street; the men watching at the
# corner draw back as they come. The stable "would have been occupied for the first time on
# Wednesday", so it holds no horses and no omnibus stands at it. Their dress (the town's 1904
# gentleman's coat, until 1871 dress is drawn), where they stand and the moment they run are the
# staging's (L-1871-fire-night-3814).
RUN_FOR_IT = 9.0


def parmelee_men():
    target = frame('fire_parmelee_stables')[1]
    flee = [[226.5, -958.5], [221.6, -946.0], [221.4, -902.0]]
    men = [('j_w_parmelee', 'J. W. Parmelee', [235.0, -967.2], 'glessner_john_j_1904'),
           ('j_e_sullivan', 'J. E. Sullivan', [237.6, -966.7], 'bardwell_otis_1835')]
    cast = []
    for i, (key, name, at, dress) in enumerate(men):
        way = [[round(flee[0][0] + 0.9 * i, 2), round(flee[0][1] + 0.6 * i, 2)], [round(flee[1][0] + 1.1 * i, 2), flee[1][1]], [round(flee[2][0] + 1.1 * i, 2), round(flee[2][1] - 2.0 * i, 2)]]
        for p in [at] + way:
            assert drawn_clearance(p) >= 0.8, (key, p, round(drawn_clearance(p), 2))
        cast.append({'extra': f'fire_parmelee_{key}', 'dress': dress, 'name': name,
                     'about': 'Named by Andreas as at the new stable, "hoping to be able to prevent the destruction of the building"; the figure and its dress are reconstructed.',
                     'at': at, 'heading': 178.0 - 6 * i,
                     'beats': [{'t': 1.0 + i * 0.4, 'face': f'fire_parmelee_{men[1 - i][0]}', 'talk': True},
                               {'t': 3.5 + i * 0.3, 'heading': 172.0 + 8 * i, 'talk': False},
                               {'t': RUN_FOR_IT + 0.3 * i, 'walk': way, 'pace': 'flee'}]})
    return cast


def draw_back(cast, aid, t, by=4.5):
    """The watchers step back toward the stand at `t`, and turn to the landmark again."""
    stand, target = frame(aid)[0], frame(aid)[1]
    out = []
    for i, c in enumerate(cast):
        if '_watch_' in c['extra']:
            e, n = c['at']
            L = math.hypot(stand[0] - e, stand[1] - n) or 1
            to = [round(e + (stand[0] - e) * by / L, 2), round(n + (stand[1] - n) * by / L, 2)]
            c = c | {'beats': c.get('beats', []) + [{'t': round(t + 0.35 * i, 1), 'walk': [to], 'pace': 'hurry', 'heading': hd(to, target)}]}
        out.append(c)
    return out


# The Water Works (the Board of Public Works' report for 1871, printed by Andreas II p. 742): "a
# line of hose was laid from the hydrant, and men with buckets of water were stationed upon the roof
# and between that and the ceiling. Notwithstanding these precautions, the north end of the roof
# caught fire in several places". Three men on the engine house's flat roof (12.8 m up, inside its
# parapet: chicago_pumping_station_1871), each with a bucket, stooping to wet the slates and
# straightening to look north where it has caught. They are not shown leaving: "A few minutes before
# four o'clock, they were driven from the buildings", after the stop's hour. How many, where and
# how they work are the staging's (L-1871-fire-night-3814).
ROOF_UP = 12.8


def roof_men():
    spots = [([1194.6, 1151.5], 14.0, 'mahoney_patrick_1835'), ([1200.2, 1155.0], 352.0, 'peck_philip_1835'), ([1196.4, 1160.5], 24.0, 'bardwell_otis_1835')]
    cast = []
    for i, (at, h, dress) in enumerate(spots):
        beats, t = [], 1.5 + 1.3 * i
        for k in range(6):
            beats.append({'t': round(t, 1), 'pose': 'crouch', 'ease': 0.7})
            beats.append({'t': round(t + 2.4, 1), 'pose': 'stand', 'ease': 0.7, 'heading': round((h + (18 if k % 2 else -12)) % 360, 1)})
            t += 7.0 + 0.9 * i
        cast.append({'extra': f'fire_water_works_roof_{i}', 'dress': dress, 'name': 'A man with a bucket on the engine house roof (unnamed)',
                     'at': at, 'heading': h, 'up': ROOF_UP, 'carry': 'bucket', 'beats': beats, **({'tier': 'desktop'} if i == 2 else {})})
    return cast


def _ME():
    """This module, for scenes_3917.py's helpers (whether run as a script or imported)."""
    return sys.modules[__name__]


# ── the stops ───────────────────────────────────────────────────────────────────────────────
OPENING = ("JAUNT: THE GREAT CHICAGO FIRE. Sunday night, 8 October 1871, at the end of a dry summer. Since the 3rd of July only "
           "two and a half inches of rain have fallen on Chicago, and the West Side is built of wood. A strong wind is blowing "
           "from the south-west. The firemen are worn out: last night they fought another fire by the river, and worked on "
           "into this afternoon.\n\n"
           "Fourteen stops, hour by hour, from a cow barn on the West Side, over two rivers, to the far end of the North Side, "
           "with the night and then the day as they were. Long rides go Instantly; every place keeps its stop.\n\n"
           "It begins in a barn on DeKoven Street, at about nine o'clock.")

STOPS = [
    dict(id='oleary-barn', anchor='fire_oleary_barn', date='1871-10-08', hour='21:00', hour_evidence=['lee'],
         evidence=['barn', 'legend', 'inquiry', 'sullivan', 'lee', 'alarm', 'wind', 'little-giant', 'little-giant-lines'],
         text="Sunday 8 October 1871, about nine at night, on DeKoven Street. Behind the cottage at No. 137 stands the barn of "
              "Patrick and Catherine O'Leary, who keep cows and sell the milk to the neighbours. The "
              "loft \"had recently been filled with hay\". According to legend, Mrs. O'Leary was milking when her cow kicked over "
              "a lamp. The inquiry found the O'Learys in bed, and \"no proof that any person had been in the barn after nightfall "
              "that evening.\" Daniel Sullivan, a drayman across the street, saw the flames; \"he has a "
              "wooden leg\", and he ran anyway. He got out a calf: \"The hair on its back was on fire\". William Lee, "
              "two doors along, runs to the drug store for the alarm key and is refused it. \"The clock struck nine.\" "
              "Across the river, in the Court House tower, the watchman has not yet seen the light.",
         caption="Neighbours watch the barn burn and carry out what they can. The Little Giant gallops up; Musham and Campion run two lines of hose "
                 "through the lot, and neighbours help hold them.",
         teams=lambda: copy.deepcopy(little_giant()[1]), hoses=lambda: copy.deepcopy(little_giant()[2]),
         suction=lambda: copy.deepcopy(little_giant()[3]), props=lambda: copy.deepcopy(little_giant()[4]), crew=lambda: copy.deepcopy(little_giant()[0]),
         cast=lambda: crowd('fire_oleary_barn', [(8, -6, 'm'), (9, -2, 'w'), (7, 3, 'm'), (10, 7, 'c'), (5, 10, 'w')],
                            [(40, -12, -8, -30, 2, 'hurry', 'w', 'shawl_bundle'), (38, 14, -10, 26, 4, 'hurry', 'm', 'trunk'), (36, 6, -6, 18, 7, 'brisk', 'c', 'basket'),
                             (42, -4, -9, -16, 10, 'hurry', 'm', 'bundle', 'd'), (39, 10, -8, 12, 13, 'brisk', 'w', 'featherbed', 'd')], 0, clear_way=True)),
    dict(id='st-pauls', anchor='fire_st_pauls', date='1871-10-08', hour='22:30', hour_evidence=['bateham'], since='Ninety minutes later',
         evidence=['alarm', 'little-giant', 'riley', 'st-pauls', 'bateham', 'wind'],
         text="Half past ten, Clinton and Mather Streets. The alarm came late, and wrong. At 9:28 Mathias Schaffer, the watchman in "
              "the Court House tower, read the light through his spy-glass and called Box 342, \"nearly a mile from the fire\". "
              "One engine, the Little Giant, fought it: \"For more than thirty minutes this engine battled alone.\" Then the gale "
              "took the fire over the firemen's heads. Richard Riley, a railroad contractor up on a lumber pile, saw \"A large "
              "mass of fire\" go \"whirling through the air for more than three blocks\" onto the cupola of this church, St. "
              "Paul's. The church is down. Behind it William B. Bateham's mills, with a thousand cords of kindling wood "
              "in the yard, are going too. Bateham, a member of the city council, turns away: \"The "
              "materials from this mill will fire the South Side, and nothing can prevent it now.\"",
         caption="Families from the blocks round the church hurry north with bundles and a mattress, and a few men stop at the corner to watch the mills go.",
         cast=lambda: crowd('fire_st_pauls', [(6, -8, 'm'), (8, -4, 'm'), (7, 6, 'w'), (4, 9, 'm')],
                            [(60, -14, -12, -26, 1, 'hurry', 'w', 'bundle'), (58, 10, -14, 22, 3, 'run', 'm', 'trunk'), (55, -4, -10, -10, 5, 'hurry', 'c', 'basket'), (62, 2, -16, 4, 8, 'brisk', 'w', 'shawl_bundle'),
                             (57, -10, -12, -18, 11, 'hurry', 'm', 'featherbed', 'd')], 1) + mattress('fire_st_pauls', 30, 3.0, 4, seed=1)),
    dict(id='parmelee', anchor='fire_parmelee_stables', date='1871-10-08', hour='23:30', hour_evidence=['parmelee'], since='One hour later',
         evidence=['parmelee', 'gasworks'],
         text="Half past eleven, Jackson and Franklin Streets, across the South Branch of the river. Since half past nine brands have been falling on this side, and now one has caught. This is the new stable of "
              "the Parmelee Omnibus and Stage Company, \"the finest of its kind in the country\", built for $80,000 and to have "
              "been \"occupied for the first time on Wednesday\". J. W. Parmelee and J. E. Sullivan are here when the fire "
              "\"swept down upon them with such rapidity and terrific force as to compel them to flee for their lives.\" By "
              "midnight the gas works on Adams Street are burning, and the shanties of Conley's Patch beside them. Beyond lie the "
              "stone and marble blocks of LaSalle Street, a double row of \"fire-proof\" buildings. One writer asked: \"Would these "
              "succumb to the shower of brands and the triple-heated furnace which had been thrown about them?\"",
         caption="J. W. Parmelee and J. E. Sullivan watch the roof from the stable door, then run for their lives up Franklin Street, and the men at the corner draw back. The stable is new and empty: no horses, no omnibuses.",
         cast=lambda: draw_back(crowd('fire_parmelee_stables', [(6, -5, 'm'), (8, 4, 'm'), (5, 8, 'm')],
                            [(52, -8, -10, -18, 1, 'run', 'm'), (50, 6, -12, 14, 2, 'run', 'm'), (48, 0, -14, -2, 5, 'hurry', 'w')], 2), 'fire_parmelee_stables', RUN_FOR_IT + 0.6)
         + parmelee_men()),
    dict(id='court-house', anchor='fire_court_house', date='1871-10-09', hour='01:30', hour_evidence=['tower'], since='Two hours later',
         evidence=['tower', 'mason', 'prisoners', 'runaway'],
         text="Half past one on Monday morning, the Court House square, in the heart of the city. Mathias Schaffer, the watchman "
              "whose alarm sent the engines astray, is still in the tower. Since ten o'clock sparks have been falling on the roof; "
              "it has caught \"five or six times\", and he has put it out with two Babcock fire-extinguishers. In the basement the "
              "mayor, Roswell B. Mason, has been giving orders since midnight: gunpowder to blow up buildings, and the jail "
              "emptied. Captain Hickey has had the cells unlocked, and the prisoners \"rushed into the street\", where a passing "
              "truck of ready-made clothing is emptied in an instant; the men charged with murder go out in handcuffs. Now the "
              "tower is alight. Schaffer and his relief, Dennis Denene, set the great bell ringing, and run for the stairs. It "
              "weighs 10,849 pounds, and it is still ringing.",
         caption="Bareheaded prisoners run up Clark Street and empty a truck of ready-made clothing; men watch the tower, a runaway team tears along Washington Street, and a wagon goes by with its load alight.",
         cast=lambda: crowd('fire_court_house', [(10, -9, 'm'), (12, -3, 'm'), (9, 4, 'm'), (11, 9, 'w')],
                            [(70, -10, -6, -24, 1, 'run', 'm'), (68, 8, -8, 20, 2, 'flee', 'm'), (72, 2, -10, -4, 4, 'run', 'm'), (66, -4, -12, 8, 6, 'hurry', 'w')], 3)
         + prisoners()[0],
         # T-3815: Frear's runaway truck along Washington Street (the north half of the roadway, west, from
         # Dearborn toward LaSalle and on), and a load alight going the other way on the south half.
         teams=lambda: [runaway('express_wagon_clark_dearborn_1871', [700.0, -390.5], [340.0, -390.5], 270.0, 14.0),
                        burning_load('milk_wagon_court_house_1871', [430.0, -396.5], [720.0, -396.5], 90.0, 1.0),
                        # T-3817: the truck of ready-made clothing the prisoners empty at the Randolph Street corner.
                        prisoners()[1]]),
    dict(id='sherman-house', anchor='fire_sherman_house', date='1871-10-09', hour='02:05', hour_evidence=['mason', 'sherman-hour'], since='35 minutes later',
         evidence=['mason', 'sherman', 'sherman-hour', 'crossing', 'runaway'],
         text="Five past two, at the corner of Clark and Randolph. Behind you the Court House bell comes \"crashing and clanging "
              "down\", and Mayor Mason, who stayed until it fell, comes out to find LaSalle Street \"like a furnace, all fire\". "
              "Across Clark Street is the Sherman House, seven stories, with more than three hundred guests. Hours ago men were "
              "tearing down its awnings to save it. A writer for the Post watched it: \"for nearly an hour the house held good. "
              "Suddenly, a spirit of flame came from a window in the third story on the southern face\". Only the night clerk and "
              "an assistant are left to wake every room, and five ladies are sick in bed. North of the hotel lies the main river, "
              "the last line between the fire and the North Side. The wind is already carrying it over.",
         caption="Hotel guests come out with what luggage they can carry and hurry away north and east; a few stop on the corner and look back at the hotel. A wagon goes up Clark Street with its load alight.",
         cast=lambda: crowd('fire_sherman_house', [(6, -7, 'm'), (7, -2, 'w'), (5, 6, 'm')],
                            [(52, -6, -8, -22, 1, 'hurry', 'w', 'shawl_bundle'), (50, 4, -10, 16, 2, 'hurry', 'm', 'trunk'), (54, 0, -12, -4, 4, 'brisk', 'm', 'bundle'), (48, 8, -6, 24, 6, 'hurry', 'w', 'birdcage'),
                             (51, -2, -9, -12, 9, 'hurry', 'm', 'trunk', 'd'), (49, 6, -7, 8, 12, 'brisk', 'w', 'basket', 'd')], 4),
         # T-3815: a load alight going north up Clark Street past the hotel (the east half of the roadway).
         teams=lambda: [burning_load('hotel_baggage_wagon_wells_1871', [590.5, -360.0], [590.5, -150.0], 0.0, 1.0, pace=3.4)]),
    dict(id='crosbys', anchor='fire_crosbys', date='1871-10-09', hour='02:20', hour_evidence=['crosbys-hour'], since='Fifteen minutes later',
         evidence=['crosbys', 'reopening', 'crosbys-falls', 'crosbys-hour'],
         text="Twenty past two, Washington Street between Dearborn and State. From the Court House the fire has turned east, "
              "This is Crosby's Opera House, opened in 1865, with seats for 2,500. All "
              "summer it was closed while $80,000 went on new ornament, upholstery and frescoes. It "
              "was to open again tomorrow night, Monday, with Theodore Thomas and his orchestra, and tonight, \"only an hour or two "
              "before the fire, it was lit up for the first time, that its effects might be seen by gaslight.\" Now the roof "
              "catches. \"In almost the time it takes to write these lines,\" wrote James Sheahan and George Upton, two Chicago "
              "newspapermen, the handsomest auditorium in the country is gone. The St. James Hotel next door, which \"had two or "
              "three times before stood the test of fire\", falls with it. And on the far side of the main river, the North Side "
              "has caught.",
         caption="People from the hotels and the stores on Washington Street hurry east toward the lake; two men stand in the roadway and watch the opera house roof.",
         cast=lambda: crowd('fire_crosbys', [(8, -6, 'm'), (9, 5, 'm'), (6, 9, 'w')],
                            [(38, -10, -6, -26, 1, 'hurry', 'm', 'bundle'), (36, 10, -8, 26, 2, 'hurry', 'w', 'shawl_bundle'), (40, 0, -10, 12, 5, 'brisk', 'c'),
                             (37, -6, -7, -14, 8, 'hurry', 'm', 'trunk', 'd')], 5)),
    dict(id='north-side', anchor='fire_state_kinzie', date='1871-10-09', hour='02:30', hour_evidence=['wright'], since='Ten minutes later',
         evidence=['crossing', 'wright', 'mason-north', 'asleep', 'one-works'],
         text="Half past two, north of the main river, where the State Street viaduct comes down at Kinzie Street. The river did "
              "not stop it. \"About the time that the Sherman House was ablaze\", the wind carried the fire over the water, and it "
              "\"broke out just north of the bridge, at State street.\" Now Wright's stable on this corner is burning. An hour ago "
              "Judge Lambert Tree crossed the bridge when it \"was then "
              "burning in spots\". Mayor Mason and his son, cut off on the South Side, are coming over by the Wells Street bridge "
              "to get round the fire, and will find it here ahead of them. North of this corner most people are asleep; many will "
              "wake to find themselves \"surrounded by fire.\" Half a mile away on the lake shore stands the one building that pumps "
              "the water for the whole city.",
         caption="North Side people woken by the glare come out half-dressed, and the first of them start away north up State Street with what they can carry.",
         cast=lambda: north_up_state(crowd('fire_state_kinzie', [(6, -6, 'w'), (8, 0, 'm'), (6, 6, 'm'), (4, 9, 'c')],
                            [(52, -6, -4, -20, 2, 'hurry', 'w', 'birdcage'), (50, 6, -6, 18, 3, 'hurry', 'm', 'featherbed'), (54, 0, -8, 4, 6, 'brisk', 'm', 'trunk'),
                             (51, -10, -5, -14, 9, 'hurry', 'w', 'bundle', 'd'), (53, 3, -7, 10, 12, 'brisk', 'c', 'basket', 'd')], 6))),
    dict(id='water-works', anchor='fire_water_works', date='1871-10-09', hour='03:20', hour_evidence=['waterworks'], since='Fifty minutes later',
         evidence=['waterworks', 'roof-buckets', 'one-works', 'water-tower', 'tower-stands'],
         text="Twenty past three, Chicago Avenue at the lake shore. Here are the Water Works: the engine house, and a hundred and "
              "fifty feet west of it the Water Tower, a stone tower round an iron column 130 feet high, up which the pumps force "
              "the water for the whole city. The engineer, Frank Trautman, has his engines running at thirty million gallons a "
              "day. Men with buckets of water are on the engine house roof. D. W. Fuller sees \"a fire-brand, apparently twelve feet "
              "in length,\" come whirling toward the tower and strike the corner of the engine house. \"In an instant, the roof was "
              "aflame.\" Fuller looks at his watch: \"exactly twenty minutes past three.\" A few minutes before "
              "four the men are driven out. The tower will stand; the engines will stop. From now on the firemen can fight only "
              "where they can draw water from the river.",
         caption="Men with buckets of water work on the engine house roof; men from the works and the breweries along the shore watch it from Chicago Avenue, and families go by toward the lake.",
         cast=lambda: crowd('fire_water_works', [(10, -8, 'm'), (12, -2, 'm'), (9, 5, 'm'), (11, 10, 'w')],
                            [(30, -16, -6, -30, 2, 'hurry', 'w', 'bundle'), (34, 16, -8, 28, 4, 'hurry', 'm', 'trunk'), (28, -2, -10, -14, 7, 'brisk', 'c', 'basket'),
                             (32, 8, -7, 16, 10, 'hurry', 'w', 'birdcage', 'd')], 7)
         + roof_men()),
    # T-3917: the people in the lake (Judge Tree, Andreas p. 744); the staging is scenes_3917.py's.
    dict(id='the-sands', anchor=F17.SANDS, date='1871-10-09', hour='07:00', hour_evidence=['sands-hour'], since='A few hours later',
         evidence=['tree-grounds', 'tree-water', 'tree-canary', 'sands-hour'],
         text="Seven o'clock on Monday morning, at the foot of Erie Street. Judge Lambert Tree reached these grounds by the "
              "lake between three and four, and found \"thousands of men, women and children\". The sand was \"dotted all over, at "
              "short intervals, with piles of trunks, chairs, tables, beds\" and furniture. Soon after daylight the piles began "
              "to burn, then the lumber yards to the south. \"Man and beast alike rushed to the water's edge, and into the "
              "water\". Some drove their horses into the lake, and people \"clambered upon the wagons\". Now \"the lake was lined "
              "with people who were standing in the water at various depths, from their knees to their waists, all with their "
              "backs to the storm of fire\". A young girl near the judge keeps a canary in a cage, and looks now and then to see "
              "if the bird is all right.",
         caption="People stand in the lake to their knees and waists with their backs to the fire; a team stands in the water with people up on its wagon, and goods burn on the sand.",
         cast=lambda: F17.sands_cast(_ME()), teams=lambda: F17.sands_teams(_ME()), props=lambda: F17.sands_props(_ME())),
    dict(id='tribune', anchor='fire_tribune', date='1871-10-09', hour='07:30', hour_evidence=['tribune-hour'], since='Thirty minutes later',
         evidence=['bross', 'medill-white', 'tribune-falls', 'tribune-hour'],
         text="Half past seven on Monday morning, Dearborn and Madison Streets, in daylight. On this corner stands the Tribune "
              "building, which its owners call fireproof. At daybreak William Bross, "
              "a former lieutenant governor of Illinois and one of the paper's owners, rode here and \"found everything safe\". "
              "When fire crept under the sidewalk into the barber's shop in the basement, Bross put it out with his partners, "
              "Joseph Medill, one of the chief stockholders, and Horace White, the editor, \"with water and one of Babcock's "
              "fire-extinguishers.\" The forms went down to the presses for the morning's paper. Then the fire came back from the "
              "south, past the great Palmer House, to McVicker's Theatre across a narrow alley. \"The iron shutters on the alley "
              "side, bent by the fire, sprung out of place\". The Tribune goes, and with the Water Works gone there is nothing to "
              "stop what comes next.",
         caption="Printers and clerks come out of the Tribune with armfuls of papers and hurry up Dearborn Street; a few men stand on the burned corner opposite.",
         cast=lambda: crowd('fire_tribune', [(6, -6, 'm'), (8, 4, 'm'), (5, 8, 'm')],
                            [(40, -6, -8, -22, 1, 'hurry', 'm', 'papers'), (42, 6, -10, 18, 3, 'brisk', 'm', 'papers'), (38, 0, -12, -2, 6, 'hurry', 'w', 'shawl_bundle'),
                             (41, -2, -9, -10, 9, 'hurry', 'm', 'papers', 'd')], 8)),
    dict(id='state-street', anchor='fire_field_leiter', date='1871-10-09', hour='08:00', hour_evidence=['field-hour'], since='Thirty minutes later',
         evidence=['palmer', 'field-leiter', 'field-hour'],
         text="Eight o'clock, State Street at Washington. This store of white Massachusetts marble belongs to Potter Palmer, who "
              "built the Palmer House hotel a few blocks south. He rents it to Field, Leiter and Co., dry goods importers, for "
              "$52,000 a year. At first light their own men were \"showering that massive pile of pure marble and iron with water "
              "from their own pumping engines.\" Now the streams \"had ceased to run\", because the Water Works are gone, and men "
              "are carrying goods out of the lower floor into wagons. The fire comes at it \"from the north and eastwardly in the "
              "rear, and it soon yielded.\" Down State Street the Palmer House is already a ruin. On the North Side the fire has "
              "been running since half past two, and it has not stopped.",
         caption="Wagons wait at the kerb while men carry bolts of cloth out of the store; shoppers' carriages and porters hurry the goods away up State Street.",
         cast=lambda: crowd('fire_field_leiter', [(7, -8, 'm'), (9, 6, 'w'), (5, 10, 'm')],
                            [(40, -6, -6, -24, 1, 'hurry', 'm', 'bolt'), (42, 4, -8, 20, 2, 'hurry', 'm', 'bolt_blue'), (38, 0, -10, -4, 5, 'brisk', 'w', 'shawl_bundle'), (44, 8, -6, 26, 8, 'hurry', 'm', 'bolt')], 9)
         + loaders('fire_field_leiter', [844.7, -371.0], [841.4, -371.6], ['bolt', 'bolt_blue', 'bolt', 'bolt_blue'], seed=2),
         teams=lambda: [{'team': 'express_wagon_state_madison_1871', 'at': [839.4, -371.2], 'heading': 0.0, 'load': 'load_dry_goods',
                         'beats': [{'t': 34, 'walk': [[839.4, -350.0], [839.6, -330.0]], 'pace': 'brisk'}]}]),
    # T-3917: the powder at Harrison Street (Andreas pp. 739-740); the staging is scenes_3917.py's.
    dict(id='harrison-street', anchor=F17.HARRISON, date='1871-10-09', hour='10:00', hour_evidence=['harrison-hour'], since='Two hours later',
         evidence=['harrison-powder', 'church-stands', 'white-powder', 'harrison-hour'],
         text="Ten o'clock on Monday morning, Harrison Street east of State, at the south edge of the fire. Since seven it has "
              "worked down State Street and Wabash Avenue, past Adams, Jackson and Van Buren to Congress Street. \"Only two "
              "engines were in that section of the city, and these were powerless from want of water.\" So the effort is made "
              "here, on the north side of Harrison, with gunpowder: a square box-wagon has brought \"several hundred pounds of "
              "powder\". The wooden house on the corner of State \"was laid flat by two charges of powder\", and the double brick "
              "beside it \"met the same fate\". Now the small frame house by the Wabash Avenue Methodist Church is alight, and "
              "the kegs are set against it. On Michigan Avenue, Horace White heard the \"loud detonations\": they \"gave us all "
              "heart again.\" This is \"the real turning-point of the disaster\".",
         caption="Two men stoop at the kegs against the burning frame house and run back; the powder wagon is driven off, the crowd steps back, and the house goes up. The church beyond it stands. Two engines stand idle, without water.",
         cast=lambda: F17.harrison_cast(_ME()), teams=lambda: F17.harrison_teams(_ME()), props=lambda: F17.harrison_props(_ME()),
         blasts=lambda: F17.harrison_blasts(_ME())),
    dict(id='ogden-house', anchor='fire_ogden_house', date='1871-10-09', hour='12:00', hour_evidence=['ogden-hour'], since='Two hours later',
         evidence=['ogden', 'first-mayor', 'st-michaels', 'monday', 'ogden-hour'],
         text="Midday on Monday, on the North Side, before the house of Mahlon D. Ogden, brother of William B. Ogden, Chicago's "
              "first mayor. It is made of wood, and it is standing. In front of it lies Washington Park, which "
              "filled in the night with fugitives and their furniture, until the fire came through and burned \"the accumulated "
              "furniture of fifty families.\" Men inside tore up the carpets, spread them over the walls "
              "and kept them wet, and when the hydrant failed, \"Several barrels of cider were used to saturate the carpets\". "
              "Around it now is \"nothing but this solitary building in an area of 2,600 acres.\" A mile north the fire is nearing "
              "St. Michael's, the great brick German church, whose steeple it will burn. "
              "Ahead of the fire, the people of the North Side are running for the lake and the old cemetery.",
         caption="The men who saved the house stand in the burnt park looking at it; a family picks through what is left of their furniture.",
         cast=lambda: [dict(c, **({'pose': 'crouch'} if c['extra'].endswith(('_watch_3', '_watch_4')) else {}))
                       for c in crowd('fire_ogden_house', [(10, -6, 'm'), (12, 0, 'm'), (9, 6, 'm'), (6, -10, 'w'), (5, -12, 'c')], [], 10)],
         props=lambda: [{'kind': 'chair', 'at': mark('fire_ogden_house', 6.6, -4.2), 'heading': 30.0},
                        {'kind': 'trunk', 'at': mark('fire_ogden_house', 7.4, -5.6), 'heading': 300.0}]),
    dict(id='old-cemetery', anchor='fire_old_cemetery', date='1871-10-09', hour='18:30', hour_evidence=['cemetery-hour'], since='Six hours later',
         evidence=['cemetery', 'chapel-chairs', 'beach', 'prairie', 'cemetery-hour'],
         text="Nightfall on Monday, the old City Cemetery at the south end of Lincoln Park. Most of its dead were moved years ago, "
              "leaving \"some old headstones scattered about\" among the grass and the small oaks. \"By nightfall on Monday there "
              "could not have been less than thirty thousand men, women, and children, huddled within this ghostly inclosure.\" "
              "They carried in beds, chairs and bundles, and many have watched them \"burn up before their eyes.\" South along the lake shore, \"Along the beach "
              "were judges, merchants, doctors, workingmen, women and children\", and \"Ladies were seen moving their chairs into "
              "the water, and sitting on the top of the backs\". Thousands more have gone west to the open prairie. Here they are "
              "\"blinded by smoke, weakened by hunger, and choking with thirst\", and nobody can say where the fire will stop.",
         caption="Families sit among the old graves with their bundles and chairs, looking south at the glow; others are still coming in from the burning streets.",
         cast=lambda: crowd('fire_old_cemetery', [(8, -8, 'w'), (10, -3, 'm'), (7, 3, 'c'), (9, 8, 'w'), (12, 12, 'm'), (6, -12, 'm')],
                            [(60, -8, 6, -6, 1, 'slow', 'w', 'shawl_bundle'), (64, 6, 8, 10, 3, 'slow', 'm', 'featherbed'), (62, -2, 7, 2, 6, 'slow', 'm', 'trunk', 'd')], 11),
         # The goods set down between the stand and the watchers, clear of the lines the others walk.
         props=lambda: [{'kind': 'bundle', 'at': mark('fire_old_cemetery', 9.4, -4.6), 'heading': 0.0},
                        {'kind': 'chair', 'at': mark('fire_old_cemetery', 10.2, 5.6), 'heading': 200.0},
                        {'kind': 'trunk', 'at': mark('fire_old_cemetery', 8.6, 6.8), 'heading': 120.0},
                        {'kind': 'shawl_bundle', 'at': mark('fire_old_cemetery', 11.2, -6.0), 'heading': 0.0},
                        {'kind': 'featherbed', 'at': mark('fire_old_cemetery', 12.4, 6.4), 'heading': 80.0},
                        {'kind': 'chair', 'at': mark('fire_old_cemetery', 12.6, -4.4), 'heading': 160.0}]),
]

LEGS = [
    dict(note="North-east from the barn, the way the wind blew: this leg goes Instantly.", mode='instantly',
         story="North-east across Taylor Street through the wooden cottages, the way the wind is carrying the fire.", evidence=['wind'], story_evidence=['wind']),
    dict(note="Across the South Branch to Jackson Street: this leg goes Instantly.", mode='instantly',
         story="Over the South Branch of the river, as the brands come down on the South Side.", evidence=['parmelee'], story_evidence=['parmelee']),
    dict(note="North through the business district to the Court House square: this leg goes Instantly.", mode='instantly',
         story="North and east, two hours on, through the gas works' glare toward the heart of the city.", evidence=['gasworks'], story_evidence=['gasworks']),
    dict(story="Across the square to its corner on Clark and Randolph.", evidence=['sherman'], story_evidence=['sherman']),
    dict(story="East along Randolph and down to Washington Street, the way the fire turned.", evidence=['crosbys-falls'], story_evidence=['crosbys-falls']),
    dict(note="North over the main river by the State Street bridge: this leg goes Instantly.", mode='instantly',
         story="Over the main river, where the State Street bridge is burning in spots.", evidence=['wright'], story_evidence=['wright']),
    dict(note="Half a mile north-east to the lake shore: this leg goes Instantly.", mode='instantly',
         story="North-east through the North Side to the lake shore at Chicago Avenue.", evidence=['waterworks'], story_evidence=['waterworks']),
    dict(note="South along the lake shore to the foot of Erie Street, hours on: this leg goes Instantly.", mode='instantly',
         story="South along the lake shore to the foot of Erie Street, as day comes up over the water.", evidence=['tree-grounds'], story_evidence=['tree-grounds']),
    dict(note="Back over the river to the South Side: this leg goes Instantly.", mode='instantly',
         story="Back over the river to the South Side. The sun is up behind the smoke.", evidence=['bross'], story_evidence=['bross']),
    dict(story="East along Madison and up State Street to Washington.", evidence=['field-leiter'], story_evidence=['field-leiter']),
    dict(note="South down State Street to Harrison Street, two hours on: this leg goes Instantly.", mode='instantly',
         story="South down State Street, two hours on, to where the fire has reached Congress Street.", evidence=['harrison-powder'], story_evidence=['harrison-powder']),
    dict(note="Over the river again to the North Side: this leg goes Instantly.", mode='instantly',
         story="Over the river again to the North Side, where the fire has run north all morning.", evidence=['monday'], story_evidence=['monday']),
    dict(note="North with the crowds to Lincoln Park: this leg goes Instantly.", mode='instantly',
         story="North with the crowds, to the old cemetery at the edge of Lincoln Park.", evidence=['cemetery'], story_evidence=['cemetery']),
]

ENDINGS = [
    dict(id='the-rain', evidence=['end', 'rain', 'toll', 'proclamation'],
         text="Monday night, 9 October 1871. At about half past ten the fire reaches the north end of Lincoln Park and burns the "
              "house of Dr. John H. Foster on Fullerton Avenue, \"just twenty-five hours from the commencement of the fire, and "
              "about four miles distant from the place of its origin.\" There it \"spent itself\". Then \"About eleven o'clock Monday "
              "night, the sky, as if in remorse at what the fiery element had done, poured down floods of rain.\" In the cemetery "
              "and on the prairie the people stand in it, soaked. The count, when it was made: 2,124 acres burned, 17,450 "
              "buildings destroyed, 98,500 people homeless, and \"more than 250\" dead. The mayor's first proclamation pledged the "
              "city's credit \"for the necessary expenses for the relief of the suffering\", and ended: \"It is believed the fire "
              "has spent its force and all will soon be well.\""),
]

PREMISE = ("Sunday night, 8 October 1871, to the rain on Monday night, in fourteen stops at their hours: the O'Leary barn, the "
           "Court House bell, Crosby's Opera House, the river crossed, the Water Works, people in the lake, the powder at Harrison "
           "Street and the North Side.")

KEEPSAKE = {'family': 'News & Knowledge', 'id': 'mason-proclamation', 'title': "Mayor Mason's proclamation, October 1871",
            'text': "\"Public order will be preserved.\" The first proclamation of the mayor after the fire, as Sheahan and Upton printed it that autumn."}

# ── the narrator's direction (T-3578 format): a lead tag and edits that add only tags ─────────
P, LP = '[short pause]', '[long pause]'
DIRECTION = {
    'opening:opening': ('[hushed, ominous]', [('It begins in a barn', f'{P} It begins in a barn')]),
    'stop:oleary-barn': ('[quietly]', [('According to legend,', '[wryly] According to legend,'), ('"The clock struck nine."', f'{P} "The clock struck nine."'),
                                       ('Across the river, in the Court House tower,', f'{LP} [low] Across the river, in the Court House tower,')]),
    'stop:st-pauls': ('[urgent]', [('The alarm came late, and wrong.', '[grimly] The alarm came late, and wrong.'), ('Bateham, a member of the city council, turns away:', f'{P} Bateham, a member of the city council, turns away:')]),
    'stop:parmelee': ('[tense]', [('One writer asked:', f'{P} One writer asked:')]),
    'stop:court-house': ('[urgent]', [('Now the tower is alight.', f'{P} Now the tower is alight.'), ('and it is still ringing.', '[low] and it is still ringing.')]),
    'stop:sherman-house': ('[dramatic]', [('The wind is already carrying it over.', f'{P} [low] The wind is already carrying it over.')]),
    'stop:crosbys': ('[wistful]', [('Now the roof catches.', f'{P} [grimly] Now the roof catches.')]),
    'stop:north-side': ('[urgent]', [('The river did not stop it.', '[grimly] The river did not stop it.'), ('Half a mile away on the lake shore', f'{LP} Half a mile away on the lake shore')]),
    'stop:water-works': ('[tense]', [('Fuller looks at his watch:', f'{P} Fuller looks at his watch:'), ('The tower will stand; the engines will stop.', f'{P} [low] The tower will stand; the engines will stop.')]),
    'stop:tribune': ('[measured]', [('Then the fire came back from the south,', f'{P} [grimly] Then the fire came back from the south,')]),
    'stop:state-street': ('[measured]', [('Now the streams', f'{P} Now the streams')]),
    'stop:the-sands': ('[hushed]', [('Now "the lake was lined', f'{P} Now "the lake was lined')]),
    'stop:harrison-street': ('[tense]', [('Now the small frame house', f'{P} Now the small frame house'), ('This is "the real', f'{P} [quietly] This is "the real')]),
    'stop:ogden-house': ('[quietly]', [('It is made of wood, and it is standing.', '[wonder] It is made of wood, and it is standing.')]),
    'stop:old-cemetery': ('[hushed]', [('and nobody can say where the fire will stop.', '[softly] and nobody can say where the fire will stop.')]),
    'ending:the-rain': ('[slowly]', [('Then "About eleven', f'{LP} [relieved] Then "About eleven'), ('The count, when it was made:', f'{LP} [somber] The count, when it was made:')]),
}


# ── building ────────────────────────────────────────────────────────────────────────────────
def read_s(text):
    return max(8, round(len(text.split()) / 3.8))


def dev_version(path):
    try:
        raw = subprocess.run(['git', 'show', f'origin/dev:chicago/4d/{path.relative_to(ROOT)}'], cwd=ROOT, capture_output=True, text=True, check=True).stdout
        return json.loads(raw)['content_version'] + 1
    except Exception:
        return 1


# T-3814: the stops whose people carry goods (the 'goods' claim is their evidence).
GOODS_STOPS = {'oleary-barn', 'st-pauls', 'sherman-house', 'crosbys', 'north-side', 'water-works', 'the-sands', 'tribune', 'state-street', 'old-cemetery'}


def build():
    staging = C.staging(TITLE)
    used = []

    def use(ids):
        for i in ids:
            if i not in used: used.append(i)
    stops = []
    for k, s in enumerate(STOPS):
        ev = list(s['evidence']) + (['drought'] if k == 0 else []) + (['goods'] if s['id'] in GOODS_STOPS else []) + ['stand', 'stage']
        use(ev)
        stop = {'id': s['id'], 'destination': {'kind': 'anchor', 'id': s['anchor']}, 'text': s['text'], 'read_s': read_s(s['text']),
                'evidence': ev, 'next': STOPS[k + 1]['id'] if k + 1 < len(STOPS) else ENDINGS[0]['id'],
                'hour': s['hour'], 'date': s['date'], 'hour_evidence': s['hour_evidence']}
        if 'since' in s: stop['since'] = s['since']
        stop['stage'] = {'caption': s['caption'], 'liberty': C.LIBERTY, 'cast': s['cast']()}
        if 'teams' in s:
            stop['stage']['teams'] = s['teams']()
            # T-3815: nobody is in a moving team's way when it comes.
            give_way(stop['stage']['cast'], stop['stage']['teams'], frame(s['anchor'])[1])
        # T-3830: a fire company's crew rides and runs with its own engine (not stepped out of its way).
        if 'crew' in s:
            stop['stage']['cast'] = make_way_for_lines(stop['stage']['cast'], s['hoses']()) + s['crew']()
        for key in ('hoses', 'suction'):
            if key in s: stop['stage'][key] = s[key]()
        if 'props' in s:
            stop['stage']['props'] = s['props']()
            # T-3814: nothing is set down where someone stands or walks.
            for pr in stop['stage']['props']:
                gap = _clear_of_cast(pr['at'], stop['stage']['cast'])
                assert gap >= 1.2, (s['id'], pr['kind'], round(gap, 2))
        if 'blasts' in s:
            # T-3917: the houses the stage blows up, each one named in data/fire/1871.json's blasts.
            stop['stage']['blasts'] = s['blasts']()
        stops.append(stop)
    legs = []
    for leg in LEGS:
        use(leg['evidence'] + leg['story_evidence'])
        assert len(leg['story']) <= 180, leg['story']
        legs.append({k: leg[k] for k in ('note', 'mode', 'story', 'evidence', 'story_evidence') if k in leg})
    endings = []
    for e in ENDINGS:
        use(e['evidence'])
        endings.append({'id': e['id'], 'default': True, 'completion_eligible': True, 'read_s': read_s(e['text']), 'text': e['text']})
    use(['proclamation', 'the-lost'])
    evidence = [({'id': cid} | staging[cid]) if cid in staging else ({'id': cid} | C.CLAIMS[cid]) for cid in used]
    path = ROOT / f'data/jaunts/{ID}.json'
    doc = {
        'schema_version': 1, 'content_version': dev_version(path),
        'category': 'The Great Fire', 'menu_group': 'Stories', 'menu_rank': 1, 'grade_band': GRADE_BAND, 'featured': True,
        'review_required': False, 'id': ID, 'scene': '1871', 'title': TITLE, 'premise': PREMISE,
        'default_mode': 'fly', 'allowed_modes': ['fly', 'instantly'], 'long_form': True,
        'ambience': {'season': 'fall'},
        'opening': {'text': OPENING, 'read_s': read_s(OPENING)},
        'stops': stops, 'legs': legs, 'endings': endings, 'keepsake': KEEPSAKE,
        'evidence': evidence, 'liberties': [C.LIBERTY, 'L-1871-fire-night-3814', 'L-1871-firemen-3830'],
    }
    assert len(PREMISE) <= 260, len(PREMISE)
    for s in stops:
        n = len(s['text'].split())
        assert 25 <= n <= 150, (s['id'], n)
    return path, doc


GRADE_BAND = '6-8'


def words(text):
    """tools/narrate_jaunts.mjs spokenWords: the words alone, tags, case and punctuation aside."""
    return re.findall(r'[^\W_]+', re.sub(r'\[[^\]]*\]', ' ', text).lower())


def opening_script(doc):
    """renderers/web/js/narration.js openingScript: the title, then the welcome without its leading
    "JAUNT: ITS TITLE." line, which the title replaces."""
    paras = [t.strip() for t in re.split(r'\n\s*\n', doc['opening']['text']) if t.strip()]
    if paras: paras[0] = re.sub(r'^JAUNT:\s*[^.!?]*[.!?]\s*', '', paras[0])
    body = '\n\n'.join(p for p in paras if p)
    return f"{doc['title'].strip()}.\n\n{body}" if body else ''


def direction(doc):
    texts = {'opening:opening': opening_script(doc), **{f'stop:{s["id"]}': (f"{s['since']}. " if s.get('since') else '') + s['text'] for s in doc['stops']},
             **{f'ending:{e["id"]}': e['text'] for e in doc['endings']}}
    scripts, misses = {}, []
    for key, text in texts.items():
        lead, edits = DIRECTION.get(key, ('', []))
        out = text
        for old, new in edits:
            if out.count(old) != 1: misses.append(f'{key}: {old!r} found {out.count(old)} times'); continue
            out = out.replace(old, new)
        out = (lead + ' ' + out).strip() if lead else out
        if words(out) != words(text): misses.append(f'{key}: the performed words differ from the panel\'s')
        scripts[key] = out
    if set(DIRECTION) - set(texts): misses.append(f'direction for parts it does not have: {sorted(set(DIRECTION) - set(texts))}')
    return {'$comment': "T-3578 format, written by docs/RESEARCH/jaunt-great-fire-3691/build.py: the same words as the panel shows, with "
                        "audio tags in square brackets and [short pause]/[long pause] for pauses. Performance only: a hush or a low "
                        "voice is a reading of the story, not evidence of how anyone spoke (L-jaunt-voices-3578). Keyed <part>:<id>. "
                        "A stop's `since` lead is read with it (narration.js narrationScripts).",
            'version': 1, 'jaunt': doc['id'], 'scripts': scripts}, misses


def scene_with_anchors():
    """The scene's viewpoints with ours in them: one already there in its place (within 0.5 m and 1
    degree) is kept as it is, with whatever a later tool measured onto it, and in its order (T-3814)."""
    scene = json.loads(SCENE_PATH.read_text())
    want = {a[0]: scene_anchor(a) for a in ANCHORS}
    out, seen = [], set()
    for a in scene['anchors']:
        w = want.get(a['id'])
        if w is None: out.append(a); continue
        seen.add(a['id'])
        same = (math.hypot(a['local_e'] - w['local_e'], a['local_n'] - w['local_n']) <= 0.5
                and abs(((a.get('yaw_deg', 0) - w['yaw_deg'] + 540) % 360) - 180) <= 1.0)
        out.append(a if same else w)
    out += [w for i, w in want.items() if i not in seen]
    scene['anchors'] = out
    return scene


def main(check=False):
    path, doc = build()
    body = json.dumps(doc, indent=2, ensure_ascii=False) + '\n'
    perf, misses = direction(doc)
    if misses:
        raise SystemExit('direction refused:\n  ' + '\n  '.join(misses))
    dpath = ROOT / f'data/narration/direction/{ID}.json'
    # The narration work tunes this file by hand (T-3696 smooth style, T-3809 the voiced reading):
    # a script whose words still match the panel's is kept as tuned, and so are its other keys
    # ('style'); only a part whose words changed is written afresh.
    if dpath.exists():
        tuned = json.loads(dpath.read_text())
        for key, script in (tuned.get('scripts') or {}).items():
            if key in perf['scripts'] and words(script) == words(perf['scripts'][key]):
                perf['scripts'][key] = script
        order = list(tuned) + [k for k in perf if k not in tuned]
        perf = {k: (perf[k] if k in perf else tuned[k]) for k in order}
    dbody = json.dumps(perf, indent=2, ensure_ascii=False) + '\n'
    sbody = json.dumps(scene_with_anchors(), indent=2, ensure_ascii=False) + '\n'
    rbody = json.dumps(roam_doc(), indent=2, ensure_ascii=False) + '\n'
    outs = [(path, body), (dpath, dbody), (SCENE_PATH, sbody), (ROAM_PATH, rbody)]
    if check:
        stale = [str(p.relative_to(ROOT)) for p, b in outs if not p.exists() or p.read_text() != b]
        if stale: raise SystemExit('stale: ' + ', '.join(stale) + '; run build.py')
        print('the-great-fire: as built')
        return
    for p, b in outs:
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(b)
    w = [len(s['text'].split()) for s in doc['stops']]
    print(f'wrote {path.relative_to(ROOT)}: {len(doc["stops"])} stops ({min(w)}-{max(w)} words), '
          f'{sum(len(s["stage"]["cast"]) for s in doc["stops"])} castmates, {len(doc["evidence"])} claims; {len(ANCHORS)} viewpoints in 1871')


if __name__ == '__main__':
    main('--check' in sys.argv)
