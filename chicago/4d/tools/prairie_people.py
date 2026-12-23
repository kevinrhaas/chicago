#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""T-3548: reproducible casting and days for the researched Prairie Avenue roster.

Identity, birth and presence come from the household records. Everything this tool
chooses for an unpictured person is a labelled liberty, never a new census reading.
Run after compile_scene.py --scene 1904; --check compares every generated file.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path

import finery_1904

ROOT = Path(__file__).resolve().parents[1]
LIBERTY = 'L-prairie-people-3548'
CHILD_LIBERTY = 'L-prairie-younger-3550'
LOOKS_LIBERTY = 'L-prairie-likenesses-3547'
MALE_STAFF = {'henry_deneke', 'joseph_daniels', 'b_f_plummer', 'fred_stump',
              'thomas_benson', 'john_dunford', 'james_mason', 'arthur_george_parker',
              'daniel_bain', 'james_halligan', 'valentine_nier', 'john_olson',
              'george_hauser', 'peter_benson', 'paul_rasmussen', 'thomas_nelson',
              'ernest_sibbald', 'charles_lingquist', 'robert_bain', 'james_o_keith',
              'robert_grimmond', 'clarence_clough', 'hugh_fields', 'john_halloran',
              'terry_young', 'alex_dumas_jr', 'alfred_johnson', 'hans_johnson',
              'john_bailey', 'chris_johnson', 'henry_windish', 'samuel_whatter_jr',
              'harry_walker', 'axel_carlson', 'frank_allen', 'christ_jorgensen',
              'edward_carlson', 'peter_wilson', 'frank_manda', 'charles_rolde',
              'wm_taylor', 'john_clarke', 'james_robertson', 'thomas_goodwin',
              'william_wellington', 'charles_nelson', 'august_billings'}
FEMALE_MEMBERS = {'pa1904_gregory_eleanor', 'pa1904_de_teresa_isabel',
                  'pa1904_pullman_mrs_george_m'}
PALETTE = [('navy', [.025, .038, .07]), ('charcoal', [.048, .047, .044]),
           ('brown', [.09, .053, .032]), ('dark green', [.035, .06, .045]),
           ('plum', [.075, .035, .05]), ('slate', [.075, .085, .10])]


def read(rel):
    return json.loads((ROOT / rel).read_text())


def draw(pid, key):
    return int(hashlib.sha256(f'{pid}:{key}'.encode()).hexdigest()[:8], 16) / 2**32


def choose(pid, key, values):
    return values[int(draw(pid, key) * len(values))]


def age_of(p):
    b = str((p.get('born') or {}).get('value', ''))
    return 1904 - int(b[:4]) - (len(b) >= 7 and b[5:7] > '06') if b[:4].isdigit() else None


def casting(p):
    """Presentation of the reusable body, not an attested sex field."""
    # A card named by its census first name (T-3553) keeps the Blue Book's 'Mrs.' in its id.
    if (p.get('relationship') in ('wife', 'daughter') or p['name'].startswith(('Mrs.', 'Miss ')) or p['id'] in FEMALE_MEMBERS
            or (p.get('relationship') != 'servant' and '_c1900_' not in p['id'] and '_mrs_' in p['id'])
            or p['id'].endswith('_daughter')):
        return 'female'
    if p.get('relationship') == 'servant':
        return 'male' if p['id'].split('_c1900_')[-1] in MALE_STAFF else 'female'
    return 'male'


def role_of(p, sex):
    age = age_of(p)
    if age is not None and age < 18:
        return 'child_toddler_1904' if age < 5 else ('child_' if age < 12 else 'teen_') + ('girl' if sex == 'female' else 'boy') + '_1904'
    job = (p.get('occupation') or {}).get('value', '').lower()
    if p.get('relationship') != 'servant':
        return 'lady' if sex == 'female' else 'gentleman'
    if 'coachman' in job:
        return 'coachman'
    if any(w in job for w in ('groom', 'horseman', 'stable', 'helper')):
        return 'stable_helper'
    if sex == 'male':
        return 'steward'
    if job == 'cook':
        return 'cook'
    if any(w in job for w in ('nurse', 'governess', 'companion')):
        return 'companion'
    return 'maid'


ASSETS = {'gentleman': 'glessner_john_j_1904', 'lady': 'glessner_frances_m_1904',
          'coachman': 'nelson_charles_1904_coachman', 'stable_helper': 'billings_august_1904_stable_helper',
          'steward': 'glessner_john_j_1904', 'maid': 'reynolds_mary_1904_maid',
          'cook': 'ryan_kate_1904_cook', 'companion': 'nelson_christine_1904_errand'}

CHILD_HEIGHT = {'child_boy_1904': 1.208, 'child_girl_1904': 1.205, 'child_toddler_1904': .905, 'teen_boy_1904': 1.65, 'teen_girl_1904': 1.59}
ASSETS.update({k: k for k in CHILD_HEIGHT})

def dress_for(pid, role, age=None):
    # T-3553: the women and girls of the houses each dressed as her own, by season, with the
    # trimming, cloth and hats of the years (tools/finery_1904.py, liberty L-finery-3553).
    fine = None
    if role == 'lady':
        fine = finery_1904.lady(pid, age)
    elif role == 'cook':
        fine = finery_1904.cook(pid, None)
    elif role == 'companion':
        fine = finery_1904.companion(pid, None)
    elif role == 'maid':
        fine = finery_1904.maid(pid, None)
    elif role in ('teen_girl_1904', 'child_girl_1904'):
        fine = finery_1904.girl(pid, role)
    if fine:
        rec = {'asset': ASSETS[role], **fine}
        rec['hide'] = sorted(set(rec.get('hide', []) + (['market_basket', 'basket_cloth'] if role == 'companion' else [])))
        rec.update(grade='reconstructed', liberty=finery_1904.LIBERTY, sources=finery_1904.SOURCES)
        return rec
    if role in CHILD_HEIGHT:
        palette = PALETTE + [('cream', [.40, .36, .28]), ('blue', [.13, .20, .28]), ('rose', [.30, .16, .18])]
        name, rgb = choose(pid, 'cloth', palette)
        boy = 'boy' in role
        mats = ['garment_upper__child_jacket_1904', 'garment_lower__child_trousers_1904'] if boy else ['garment_upper__child_frock_1904', 'garment_lower__child_frock_1904']
        trousers = 'long' if role == 'teen_boy_1904' else 'knee'  # human_child_1904.construct
        return {'asset': role, 'colours': {m: rgb for m in mats}, 'hide': [], 'worn': f'{name} jacket and {trousers} trousers' if boy else f'{name} frock and stockings'}
    name, rgb = choose(pid, 'cloth', PALETTE[:4] if role in ('gentleman', 'steward') else PALETTE)
    material = {'gentleman': 'garment_outer__frock_coat_black', 'steward': 'garment_outer__frock_coat_black',
                'lady': 'garment_outer__lady_jacket_black', 'coachman': 'garment_outer__livery_coat_green_1904',
                'stable_helper': 'garment_lower__trousers_dark_1904',
                'maid': 'garment_upper__maid_dress_black', 'cook': 'garment_upper__cook_print_dress',
                'companion': 'garment_lower__errand_skirt_navy'}[role]
    colours = {material: rgb}
    if role in ('maid', 'cook', 'lady'):
        colours[{'maid': 'garment_lower__maid_skirt_black', 'cook': 'garment_lower__cook_print_skirt',
                 'lady': 'garment_lower__lady_skirt_black'}[role]] = rgb
    return {'asset': ASSETS[role], 'colours': colours,
            'hide': ['market_basket', 'basket_cloth'] if role == 'companion' else [],
            'worn': f'{name} {"day dress" if role == "lady" else "coat and trousers" if role in ("gentleman", "steward") else role.replace("_", " ") + " working clothes"}'}


def looks_for(p, sex, portrait):
    pid = p['id']; age = age_of(p)
    hair = choose(pid, 'hair', ['dark_brown', 'mid_brown', 'light_brown', 'black_brown', 'sandy'])
    if age is not None and age > 58:
        hair = choose(pid, 'grey', ['white_grey', 'grey_brown'])
    cut = ('swept_up_knot_1904' if draw(pid, 'cut') > .5 else 'drawn_back_bun_1904') if sex == 'female' else 'short_side_part_1904'
    facial = []
    stand_in = bool(portrait and portrait.get('stand_in'))
    if portrait:
        cut = portrait['hair_cut']
        facial = list(portrait['facial']) if isinstance(portrait.get('facial'), list) else [portrait['facial']] if portrait.get('facial') else []
        hair = portrait.get('hair_tone', hair)
    elif sex == 'male' and (age is None or age > 25) and draw(pid, 'moustache') > .65:
        facial = ['moustache']
    if not any(f.startswith('brows_') for f in facial):   # a portrait's own brows stand in for the default
        facial += ['brows_fine'] if sex == 'female' else ['brows_full']
    if sex == 'female' and 'lashes_upper' not in facial:
        facial += ['lashes_upper']
    skin = choose(pid, 'skin', ['fair', 'light', 'ruddy', 'olive'])
    eyes = choose(pid, 'eyes', ['blue', 'grey', 'hazel', 'brown'])
    if stand_in:
        skin = portrait.get('complexion', skin); eyes = portrait.get('eyes', eyes)
    inches = round((64 if sex == 'female' else 68) + (draw(pid, 'height') - .5) * 6, 1)
    young = age is not None and age < 18
    if young:
        if not portrait:
            cut = 'girl_plait_1812' if sex == 'female' else 'cropped_1812'
        facial = ['brows_fine', 'lashes_upper'] if sex == 'female' else ['brows_full']
        # Interpolate between the approved engineering bodies, not a historical measurement.
        anchors = [(2, .85), (3, .905), (4, .99), (5, 1.06), (8, 1.205), (11, 1.40), (12, 1.45), (15, 1.59 if sex == 'female' else 1.65), (17, 1.65 if sex == 'female' else 1.74)]
        lo = max((x for x in anchors if x[0] <= age), key=lambda x: x[0])
        hi = min((x for x in anchors if x[0] >= age), key=lambda x: x[0])
        metres = lo[1] if lo[0] == hi[0] else lo[1] + (hi[1] - lo[1]) * (age - lo[0]) / (hi[0] - lo[0])
        inches = round(metres * (1 + (draw(pid, 'height') - .5) * .035) / .0254, 1)
    basis = ('No photograph of this person is known. Face, hair cut, facial hair and dress follow a stand-in portrait the owner chose as the likeness (' + portrait['source'] + '); it is not a picture of them. ' if stand_in else
             'Hair cut and facial hair follow the identified portrait; facial proportions have a separate photograph fit. ' if portrait else
             'No verified individual portrait is available. This is a distinct, seeded reconstruction, not a likeness. ')
    basis += 'Skin, eye and hair colours, stature and build are artistic choices, not demographic facts or measurements. No ancestry is inferred from a surname or photograph. The body and clothes are selected from the recorded household role; exact clothes are a liberty.'
    if young:
        basis += ' Stature is interpolated between approved child and teen engineering bodies, with small individual variation; adult aging and body-build targets are disabled.'
    if age is None:
        basis += 'An adult age is provisional because this record gives no birth year.'
    return {'format': 'chicago4d_human_looks_v1', 'ticket': 'T-3550' if young else 'T-3547', 'person_id': pid, 'scene': '1904',
            'generated_by': 'tools/prairie_people.py', 'heritage': {'origin': 'not found'},
            'complexion': {'value': skin, 'drawn': skin, 'grade': 'reconstructed'},
            'hair': {'value': hair.replace('_', ' '), 'drawn': hair, 'cut': cut, 'facial': facial,
                     'grade': 'inferred' if portrait and not stand_in else 'reconstructed',
                     **({'basis': portrait['hair_tone_basis']} if portrait and portrait.get('hair_tone_basis') else {})},
            'eyes': {'value': eyes, 'drawn': eyes, 'grade': 'reconstructed'},
            'stature': {'inches': inches, 'grade': 'reconstructed', 'basis': 'Artistic body variation; no personal measurement located.'},
            'height_scale': round(inches * .0254 / (CHILD_HEIGHT[role_of(p, sex)] if young else (1.65 if sex == 'female' else 1.75)), 4),
            **({'build': portrait['build']} if stand_in and portrait.get('build') else {}),
            **({'drawn_age': portrait['drawn_age']} if stand_in and portrait.get('drawn_age') else {}),
            'grade': 'reconstructed', 'basis': basis, 'liberty': CHILD_LIBERTY if young else LOOKS_LIBERTY}


# T-3554 (owner, 2026-11-12: "people should not be able to walk through walls or barriers"): a
# day's outdoor place stands STAND_M off every house wall and every barrier a house builds outside
# them (stoop, area walls, railings, bays: tools/prairie_barriers.py), and the walks out to it and
# along the frontage keep a skirt's half-width (prairie_barriers.SKIRT_M) off them the whole way.
STAND_M = 0.55       # human-days.js clearWayOf stands a body 0.5 m off a wall; a hair more here
OUT_M = (0.8, 1.2, 1.6, 2.0, 2.5, 3.0, 3.5, 4.0, 5.0, 6.0)   # how far out from the answering place
SIDE_M = tuple(x / 2 for x in range(-6, 7))                    # and along the frontage
WALK_M = (3.0, 2.0)                                             # the length of a frontage walk
CORE_M = 0.15        # where no walk keeps a skirt's width (a narrow front gate), the body itself still clears
# T-3553 (owner, 2026-11-23, 1729 Prairie: Emma Scott stood inside the coachman at the stoop foot):
# each person stands and walks to a place of their own, APART_M from every place already given
# (at their door or a neighbour's), so two never share one spot (the crowd's distant bodies are not
# spaced at run time, and a whole household is out together for the evening talk).
APART_M = 0.8
APART_SIDE_M = tuple(x / 2 for x in range(-12, 13))


def outdoor_points(pid, door, rings, taken=(), near=()):
    """Where `pid`'s outdoor spans stand and walk to: (at, end) in local E/N, the seeded
    first choice (0.8 m out, up to 1.5 m along, a 3 m walk along the frontage) where it is clear,
    else the nearest clear one; where no way out from the door keeps a skirt's width (a narrow
    gate in a front railing), the nearest whose way out keeps the body itself clear (CORE_M);
    None when the frontage has none. `taken`: places already given others; one
    APART_M from all of them is chosen where any is, else one as above. `near`: those of them
    out at the same hours (T-3553); one SPREAD_M from those is chosen first where the frontage has it."""
    angle = math.radians(door['outward_deg']); de, dn = math.sin(angle), math.cos(angle)
    base = (door['step']['local_e'], door['step']['local_n'])
    side = (draw(pid, 'side') - .5) * 3
    pt = lambda o, s: (round(base[0] + o * de + s * dn, 2), round(base[1] + o * dn - s * de, 2))
    own = lambda q: all(math.hypot(q[0] - t[0], q[1] - t[1]) >= APART_M for t in taken)
    spread = lambda q: own(q) and all(math.hypot(q[0] - t[0], q[1] - t[1]) >= SPREAD_M for t in near)
    for apart in ((spread, own, False) if near else (own, False) if taken else (False,)):
        # a place apart may be further along the frontage (a big household at a short stoop)
        sides = sorted({round(side, 6), *(APART_SIDE_M if apart else SIDE_M)}, key=lambda s: (abs(s - side), s))
        for r in (None, CORE_M):
            leg = (lambda a, b: rings.clear_leg(a, b)) if r is None else (lambda a, b: rings.clear_leg(a, b, r))
            for o in OUT_M:
                for s in sides:
                    at = pt(o, s)
                    if (apart and not apart(at)) or not rings.clear_point(at, STAND_M) or not leg(base, at):
                        continue
                    for length in WALK_M:
                        for sign in (1, -1):
                            end = (round(at[0] + sign * length * dn, 2), round(at[1] - sign * length * de, 2))
                            if rings.clear_point(end, STAND_M) and rings.clear_leg(at, end):
                                return at, end
    return None


# T-3553 (the owner, 2026-12-04: "I have seen lots of maids sweeping the lawn which does not make
# sense"): a maid sweeping the entrance stands on paving, never on the lawn, and moves along it as
# she sweeps. Her places are read off what was BUILT: the house's own front walk (the GLB's
# k14.yard.front_walk legs, tools/check_house_walks.py) from the stoop's foot out to the street,
# then the public walk across its mouth (data/street_grid/1904.json's row_66 band: 6 ft of walk from
# 1 ft off the lot line, which the front walk's `public_walk` socket meets). She faces out along it,
# toward the street, standing a little to the left of its middle, because the stroke carries the
# broom's head out to her right (human-tasks.js `sweep`, Muybridge's woman sweeping).
SWEEP_LEFT_M = 0.3      # her body off the walk's middle, to her left, as she faces the street
SWEEP_EDGE_M = 0.12     # her body's middle at least this far inside the walk's long edges
SWEEP_FOOT_M = 0.7      # first place this far out from the stoop's foot (STAND_M off its bottom step)
SWEEP_ALONG_M = (2.5, 2.0, 1.5, 3.0, 1.2, 0.9, 0.7)   # how far on along the paving her second place lies
PUBLIC_WALK_M = 6 * 0.3048                  # the public walk's width (row_66 'walk' band, 1-7 ft)


def front_walks():
    """{house id: (legs, placement, edge u)} for every worked 1904 house whose GLB carries a front
    walk: its legs (u0, u1, s0, s1) in the house's frame (check_house_walks.walk_legs), the sidecar
    placement that carries them into the scene, and u of the public walk's inner edge."""
    import check_house_walks as hw
    sidecars = hw.load_sidecars()
    out = {}
    for sid, phase, yard_m in hw.worked_houses():
        try:
            inst = list(hw.instances(hw._real_extras(sid, phase)))
        except OSError:
            continue
        legs = hw.walk_legs(inst)
        if not legs or sid not in sidecars:
            continue
        pub = next(sk['public_walk'] for cid, _f, _p, sk in inst if cid == 'k14.yard.front_walk')
        front = next((sk['base'][0] for cid, _f, _p, sk in inst if cid == 'k01.wall.street_front'), None)
        edge = front + yard_m if front is not None and yard_m is not None else pub[0]
        out[sid] = (legs, sidecars[sid]['placement'], max(edge, max(l[1] for l in legs)))
    return out


def paved_at(walk, e, n, inset=0.0):
    """True where (e, n) lies on the house's front walk or the public walk across its mouth, at
    least `inset` inside their edges."""
    import check_house_walks as hw
    legs, pl, edge = walk
    u, s = hw.to_frame(pl)(e, n)
    for u0, u1, s0, s1 in legs:
        if min(u0, u1) + inset <= u <= max(u0, u1) - inset and min(s0, s1) + inset <= s <= max(s0, s1) - inset:
            return True
    axis = (legs[-1][2] + legs[-1][3]) / 2
    return edge + inset <= u <= edge + PUBLIC_WALK_M - inset and abs(s - axis) <= 6.0


def sweep_points(pid, door, walk, rings, taken=(), near=()):
    """Where a maid sweeping the entrance stands and sweeps on to: (at, end, heading_deg) in local
    E/N, both on paving (`paved_at`), clear of what is built (STAND_M), the way out to `at` from
    the door's answering place and the way between them keeping a skirt's width off it, `at`
    APART_M from every place already given (and SPREAD_M from `near`, those out at her hours, where
    the paving has room: T-3553); None where the walk has no such place."""
    import check_house_walks as hw
    legs, pl, edge = walk
    world = hw.to_world(pl)
    first = legs[0]
    axis = (first[2] + first[3]) / 2
    half = abs(first[3] - first[2]) / 2
    widest = min(SWEEP_LEFT_M, max(0.0, half - SWEEP_EDGE_M))
    a, b = world(first[0], axis), world(first[0] + 1, axis)
    de, dn = b[0] - a[0], b[1] - a[1]     # +u, out of the house toward the street
    left = (-dn, de)     # her left as she faces +u (out to the street)
    heading = round(math.degrees(math.atan2(de, dn)) % 360, 1)
    def body(u, s, off):
        p = world(u, s)
        return (round(p[0] + left[0] * off, 2), round(p[1] + left[1] * off, 2))
    # Out along each leg from the stoop's foot, then along the public walk either side of the mouth.
    cands = []
    for u0, u1, s0, s1 in legs:
        mid = (s0 + s1) / 2
        lo, hi = min(u0, u1), max(u0, u1)
        u = lo + (SWEEP_FOOT_M if (u0, u1, s0, s1) == first else 0.4)
        while u <= hi - 0.2:
            cands.append(((u, mid), 'leg'))
            u += 0.4
    end_axis = (legs[-1][2] + legs[-1][3]) / 2
    for k in (0, 1, -1, 2, -2, 3, -3, 4, -4):
        cands.append(((edge + 0.6, end_axis + k * 0.8), 'public'))
    own = lambda q: all(math.hypot(q[0] - t[0], q[1] - t[1]) >= APART_M for t in taken)
    base = (door['step']['local_e'], door['step']['local_n'])
    spread = lambda q: own(q) and all(math.hypot(q[0] - t[0], q[1] - t[1]) >= SPREAD_M for t in near)
    # Where the way out from the stoop's foot to her left of the middle is pinched (a stoop's cheek,
    # a gate), nearer the middle.
    for apart in ((spread, own) if near else (own,)):
        for off in sorted({widest, widest / 2, 0.0}, reverse=True):
            for (u, s), where in cands:
                at = body(u, s, off)
                if (not paved_at(walk, *at, inset=0.05) or not apart(at) or not rings.clear_point(at, STAND_M)
                        or not rings.clear_leg(base, at)):
                    continue
                for d in SWEEP_ALONG_M:
                    for sign in (1, -1):
                        q = body(u + sign * d, s, off) if where == 'leg' else body(u, s + sign * d, off)
                        if paved_at(walk, *q, inset=0.05) and rings.clear_point(q, STAND_M) and rings.clear_leg(at, q):
                            return at, q, heading
    return None


def scene_rings(door_data):
    """Every 1904 building's walls and every Prairie house's barriers, as prairie_barriers.Rings."""
    import prairie_barriers as pb
    rings = []
    for f in sorted((ROOT / 'data/sidecars/1904').glob('*.json')):
        try:
            sc = json.loads(f.read_text())
        except ValueError:
            continue
        poly = (sc.get('footprint') or {}).get('polygon') if isinstance(sc, dict) else None
        pl = sc.get('placement') if isinstance(sc, dict) else None
        if poly and len(poly) >= 3 and pl and pl.get('vertical_anchor') != 'water':
            rings.append([pb.d1812.to_world(float(u), float(v), pl) for u, v in poly])
    for row in door_data['structures'] + door_data.get('barriers', []):
        rings += pb.rings_from_plan(row.get('barrier'), row['placement'])
    rings += plant_rings()
    return pb.Rings(rings)


# T-4176 (the owner, 2026-12-12, of the 1904 night film: "someone half in the bushes"): Terry Young
# stood 0.6 m from the trunk of 1730 Prairie's young linden, inside its low crown. A day's place and
# its walk keep out of every front-yard shrub's crown and every yard tree's low one, as they keep
# off a wall. A tree taller than TALL_TREE_M carries its crown over a head: only its trunk counts.
TALL_TREE_M = 8.0
TRUNK_R_M = 0.35


def plant_rings(path=None):
    """Front-yard shrubs and trees (data/front_yards/1904.json) as 12-sided rings of their crowns."""
    doc = json.loads((path or ROOT / 'data/front_yards/1904.json').read_text())
    out = []
    for lot in doc.get('lots', []):
        rows = [(r, False) for r in lot.get('shrubs', [])] + [(r, True) for r in lot.get('trees', [])]
        for r, tree in rows:
            e, n, _plant, h, w = r[:5]
            rad = TRUNK_R_M if tree and h > TALL_TREE_M else max(TRUNK_R_M, w / 2)
            out.append([(e + rad * math.cos(k * math.pi / 6), n + rad * math.sin(k * math.pi / 6)) for k in range(12)])
    return out


# T-3553 (the owner, 2026-12-04, 1912 Prairie at 9:15 on 1 July, ten of the Lowdens' household at
# the front gate and walk at once: "i like that there are people outside in 1904 but sometimes it
# gets excessively crowded could you prevent crowds there?"): a household takes turns out of its
# front door. Each outing of the day (the morning one, the afternoon one, the evening talk) keeps
# its season's length where the household is small; a big household's are shortened alike for all
# of them (`fair`) and laid one after another through the hours about them (`WINDOWS`), so that no
# more than OUT_AT_ONCE of it are out before its door at any moment. Nobody loses an outing: every
# resident is still out three times a day, in every season. A child under supervision brings an
# adult out with them (human-days.js carePair), so their outing counts twice.
OUT_AT_ONCE = 3
QUARTER_H = 0.25
SEASONS = (([11, 12, 1, 2], .5, .5), ([3, 4, 9, 10], 1, 1), (None, 1.5, 1.5))
WINDOWS = {'adult': ((7.5, 12.5), (12.5, 18.0), (18.0, 21.5)),
           'child': ((9.0, 13.0), (13.0, 17.0), (17.0, 19.5)),
           'teen': ((9.0, 13.0), (13.0, 17.0), (17.0, 21.0))}
# ...and those of it out together stand apart (T-3553): SPREAD_M between any two whose outings meet,
# where the frontage has such places, else APART_M as before.
SPREAD_M = 1.6


def wishes(pid, role, season):
    """The (start, length) of each of the day's three outings as the routine first had them."""
    months, morning, evening = SEASONS[season]
    if role in CHILD_HEIGHT:
        length = (.5, 1, 1.5)[season]
        return [(10, length), (15, length), (17, length / 2)]
    shift = int(draw(pid, 'shift') * 4) / 2
    return [(8 + shift, morning), (15 + shift, morning), (18, evening)]


def kind_of(role, age):
    if role not in CHILD_HEIGHT:
        return 'adult'
    return 'child' if age is not None and age < 12 else 'teen'


def floor_q(x):
    return math.floor(x / QUARTER_H + 1e-9) * QUARTER_H


def household_times(members):
    """members: [(pid, role, age)] behind one front door. Returns {pid: [[(start, length) x 3] per
    season]}, at most OUT_AT_ONCE of them (a supervised child and the adult with them two) out at
    any quarter hour, each outing within its window and after the one before it."""
    out = {pid: [None] * len(SEASONS) for pid, _r, _a in members}
    weight = {pid: 2 if role in CHILD_HEIGHT and (age is None or age < 12) else 1 for pid, role, age in members}
    total = sum(weight.values())
    # Children first (their adult comes with them), then a seeded turn order.
    order = sorted(members, key=lambda m: (m[1] not in CHILD_HEIGHT, draw(m[0], 'turn')))
    slots = int(24 / QUARTER_H)
    for si in range(len(SEASONS)):
        load = [0] * slots
        for pid, role, age in order:
            kind = kind_of(role, age)
            want, summer = wishes(pid, role, si), wishes(pid, role, len(SEASONS) - 1)
            got, after = [], 0.0
            for k, (start, length) in enumerate(want):
                lo, hi = WINDOWS[kind][k]
                # Shortened alike for every one of a big household, never below a quarter hour, and
                # in proportion to the season's own length (a winter outing stays the shorter).
                fair = OUT_AT_ONCE * (hi - lo) / total * length / summer[k][1]
                length = min(length, max(QUARTER_H, floor_q(fair)))
                lo = max(lo, after)
                w = weight[pid]
                best = None
                for ln in [length - QUARTER_H * j for j in range(int(length / QUARTER_H)) if length - QUARTER_H * j >= QUARTER_H]:
                    starts = [lo + QUARTER_H * j for j in range(int((hi - ln - lo) / QUARTER_H + 1e-9) + 1)]
                    starts.sort(key=lambda t: (abs(t - start), t))
                    for t in starts:
                        a, b = round(t / QUARTER_H), round((t + ln) / QUARTER_H)
                        if all(load[q] + w <= OUT_AT_ONCE for q in range(a, b)):
                            best = (t, ln)
                            break
                    if best:
                        break
                if best is None:
                    # Never dropped: the least crowded quarter hour in the window.
                    t = min((lo + QUARTER_H * j for j in range(int((hi - QUARTER_H - lo) / QUARTER_H + 1e-9) + 1)),
                            key=lambda t: (load[round(t / QUARTER_H)], abs(t - start)))
                    best = (t, QUARTER_H)
                t, ln = best
                for q in range(round(t / QUARTER_H), round((t + ln) / QUARTER_H)):
                    load[q] += w
                got.append((round(t, 2), round(ln, 2)))
                after = t + ln
            out[pid][si] = got
    return out


def meets(a, b):
    """True where any outing of time table `a` overlaps one of `b` in the same season."""
    return any(x[0] < y[0] + y[1] and y[0] < x[0] + x[1] for sa, sb in zip(a, b) for x in sa for y in sb)


def routine(pid, home, door, role, age=None, rings=None, taken=None, walk=None, times=None, near=()):
    # All outdoor points are beyond the answering place, along its frontage, clear of what is built
    # there, and (T-3553) apart from those already given (`taken`). A maid's are on the paving she
    # sweeps (`walk`, front_walks), not the lawn beside it.
    heading = door['outward_deg']
    swept = sweep_points(pid, door, walk, rings, taken if taken is not None else (), near) if role == 'maid' and walk and rings is not None else None
    if swept:
        got, heading = (swept[0], swept[1]), swept[2]
    else:
        got = outdoor_points(pid, door, rings, taken if taken is not None else (), near) if rings is not None else None
    # A maid with no paving she can reach before her door sees to the entrance; she does not sweep
    # the lawn (human-tasks.js reads 'seeing to' as looking it over).
    chore = 'sweeping the entrance' if swept or role != 'maid' or rings is None else 'seeing to the entrance'
    if got is None and rings is not None:
        raise ValueError(f'{pid}: no clear outdoor place before {door["id"]}')
    if got is None:
        angle = math.radians(door['outward_deg']); de, dn = math.sin(angle), math.cos(angle)
        base = door['step']; side = (draw(pid, 'side') - .5) * 3
        got = ((round(base['local_e'] + .8 * de + side * dn, 2), round(base['local_n'] + .8 * dn - side * de, 2)), None)
        got = (got[0], (round(got[0][0] + 3 * dn, 2), round(got[0][1] - 3 * de, 2)))
    if taken is not None:
        taken.append(got[0])
    at = {'local_e': got[0][0], 'local_n': got[0][1], 'heading_deg': heading}
    end = {'local_e': got[1][0], 'local_n': got[1][1]}
    if role in CHILD_HEIGHT:
        def inside(a, b, doing):
            return {'from': a, 'to': b, 'indoors': True, 'where': home, 'doing': doing}
        def outside(a, b, doing, activity):
            return {'from': a, 'to': b, 'indoors': False, 'at': at, 'activity': activity, 'doing': doing, **({'to_point': end} if activity == 'walk' else {})}
        days = []
        little = age < 5
        for si, (months, _m, _e) in enumerate(SEASONS):
            (a, la), (b, lb), (c, lc) = times[si] if times else wishes(pid, role, si)
            supper = 20 if age < 12 else 21.5
            days.append({**({'dates': {'months': months}} if months else {}), 'spans': [s for s in [
                inside(0, 7, 'sleeping in household care' if little else 'sleeping'),
                inside(7, a, 'breakfast and indoor play' if little else 'breakfast and lessons or reading'),
                outside(a, a + la, 'a short walk with a household adult' if age < 12 else 'taking the air near home', 'walk'),
                inside(a + la, b, 'meal, indoor play and a nap' if little else 'lessons, a meal and indoor occupations'),
                outside(b, b + lb, 'playing near home with a household adult' if age < 12 else 'a walk along the frontage', 'walk'),
                inside(b + lb, c, 'indoor play and family time'),
                outside(c, c + lc, 'a conversation with a household member', 'talk'),
                inside(c + lc, supper, 'supper and family time'),
                inside(supper, 24, 'sleeping') ] if s['from'] < s['to']]})
        return days
    work = {'gentleman': 'taking a walk along the house frontage', 'lady': 'taking the air and visiting along the frontage',
            'coachman': 'checking the approach before the next carriage trip',
            'stable_helper': 'checking the carriage approach', 'steward': 'checking for household deliveries',
            'maid': chore, 'cook': 'checking kitchen deliveries at the entrance',
            'companion': 'taking a short walk near the house'}[role]
    def indoors(a, b, doing):
        return {'from': a, 'to': b, 'indoors': True, 'where': home, 'doing': doing}
    def outdoors(a, b, doing, activity='work'):
        s = {'from': a, 'to': b, 'indoors': False, 'at': at, 'activity': activity, 'doing': doing}
        if activity == 'walk':
            s['to_point'] = end
        elif swept and activity == 'work':
            s['spots'] = [end]     # on along the paving as she sweeps, never off it (human-days.js)
        return s
    days = []
    for si, (months, _m, _e) in enumerate(SEASONS):
        (a, la), (b, lb), (c, lc) = times[si] if times else wishes(pid, role, si)
        spans = [indoors(0, 6.5, 'sleeping'), indoors(6.5, a, 'breakfast and preparations for the day'),
                 outdoors(a, a + la, work, 'walk' if role in ('gentleman', 'lady', 'companion') else 'work'),
                 indoors(a + la, 12.5, 'household duties' if role not in ('gentleman', 'lady') else 'correspondence and personal business'),
                 indoors(12.5, b, 'meal and afternoon duties'), outdoors(b, b + lb, work, 'walk'),
                 indoors(b + lb, c, 'preparing for the evening'),
                 outdoors(c, c + lc, 'a conversation with a household member or neighbour', 'talk'),
                 indoors(c + lc, 22, 'supper and evening duties'), indoors(22, 24, 'sleeping')]
        days.append({**({'dates': {'months': months}} if months else {}), 'spans': [s for s in spans if s['from'] < s['to']]})
    return days


def generate():
    rows = read('data/sidecars/1904/people.json')['people']
    originals = {read(str(f.relative_to(ROOT)))['person_id'] for f in (ROOT / 'data/humans/instances/1904').glob('hi_*.json')}
    portraits = {x['person_id']: x for x in read('docs/RESEARCH/prairie-portraits-3546/portraits.json')['portraits']}
    # T-3553: a stand-in the owner chose as someone's likeness where no photograph of them is
    # known (data/humans/variation/portraits/<id>.json `stand_in` + `likeness`): its hair, facial
    # hair, colouring and dress, labelled everywhere as not them.
    stand_ins, stand_in_ids = {}, set()
    for f in sorted((ROOT / 'data/humans/variation/portraits').glob('pa1904_*.json')):
        rec = json.loads(f.read_text())
        # The owner can supply a fitted stand-in without changing the person's
        # existing colouring or clothes. Its label does not require an override.
        if rec.get('stand_in') and rec['person_id'] not in portraits:
            stand_in_ids.add(rec['person_id'])
        if rec.get('stand_in') and rec.get('likeness') and rec['person_id'] not in portraits:
            stand_ins[rec['person_id']] = {**rec['likeness'], 'stand_in': True, 'source': rec['source']}
    catalog, inside, care, dresses, outputs = [], [], [], {}, {}
    records = {}
    for row in rows:
        p = next(p for p in read('data/residents_1904/' + row['file'])['persons'] if p['id'] == row['id'])
        pid = p['id']; age = age_of(p); sex = casting(p); role = role_of(p, sex)
        records[pid] = p
        status = ('alias' if p.get('own_card') else 'collective' if p.get('collective') else
                  'absent' if row['present'] == 'absent' or p.get('lived_here', {}).get('on_scene_date') == 'no' else
                  'existing' if pid in originals else 'household_care' if age is not None and age < 2 else 'ready')
        item = {'person': pid, 'home': row['lives_at'], 'status': status, 'age_1904': age,
                'portrait': 'stand_in' if pid in stand_in_ids else 'verified' if pid in portraits or p.get('portrait') or (ROOT / f'data/humans/variation/fits/{pid}.json').exists() else 'not_identified'}
        if status == 'alias':
            item['canonical'] = p['own_card']
        elif status not in ('collective', 'existing', 'household_care') and (age is None or age >= 2):
            item.update(asset_id=ASSETS[role], body_presentation=sex, casting_grade='reconstructed', role=role)
            outputs[f'data/humans/variation/looks/{pid}.json'] = looks_for(p, sex, portraits.get(pid) or stand_ins.get(pid))
            dresses[pid] = dress_for(pid, role, age)
            if pid in stand_ins and stand_ins[pid].get('dress'):
                # The stand-in portrait's own dress, all year: no dealt finery or season dresses
                # over it (T-3553); her hat is still the made one.
                own = stand_ins[pid]['dress']
                dealt = {k: v for k, v in dresses[pid].items() if k not in ('finery', 'seasons')}
                dresses[pid] = {**dealt, 'colours': {**dealt['colours'], **own['colours']}, 'worn': own['worn'],
                                **({'collar': own['collar']} if own.get('collar') else {})}
        if status == 'ready':
            inside.append({'person': pid, 'name': p['name'], 'home': row['lives_at'], 'door': row['lives_at'] + ':front',
                           'asset_id': ASSETS[role], 'ask_order': 10 if p['relationship'] != 'servant' else 30,
                           'provenance': {'grade': 'reconstructed', 'ticket': 'T-3548', 'sources': p.get('sources', []),
                                          'liberty': LIBERTY, 'basis': 'Identity from the household record; presence remains as graded there. Appearance, daily movements, company and clothes are reconstructed.'}})
        if status == 'household_care':
            care.append({'person': pid, 'name': p['name'], 'home': row['lives_at'], 'door': row['lives_at'] + ':front', 'ask_order': 15, 'age_1904': age, 'care_only': True,
                         'provenance': {'grade': 'reconstructed', 'ticket': 'T-3550', 'sources': p.get('sources', []), 'liberty': CHILD_LIBERTY,
                                        'basis': 'Identity and birth evidence remain on the household record; care, timing and caregivers are reconstructed.'}})
        catalog.append(item)
    # A care assignment is a same-household reconstruction, never a claim of parentage.
    for entry in inside + care:
        age = age_of(records[entry['person']])
        if age is None or age >= 18:
            continue
        adults = [x for x in catalog if x['home'] == entry['home'] and x['status'] in ('ready', 'existing') and (x['age_1904'] is None or x['age_1904'] >= 18)]
        adults.sort(key=lambda x: (0 if any(w in (records[x['person']].get('occupation') or {}).get('value', '').lower() for w in ('nurse', 'governess')) else 1 if records[x['person']].get('relationship') in ('head', 'wife') else 2, x['person']))
        if not adults:
            raise ValueError('No household adult for ' + entry['person'])
        entry['caregivers'] = [x['person'] for x in adults]
        entry['care_basis'] = 'Reconstructed company from adults recorded in this household; not an attested care assignment or parentage.'
        entry['age_1904'] = age
        entry['supervised'] = age < 12
        entry['routine_liberty'] = CHILD_LIBERTY
        if age >= 2:
            entry['role_review'] = 'data/humans/role_reviews/prairie_children_1904.json'
            entry['provenance']['liberty'] = CHILD_LIBERTY
            entry['provenance']['ticket'] = 'T-3550'
    # Derive doors from this full set without a circular dependency on yesterday's generated inside file.
    import derive_doors_scene as doors_tool
    previous = doors_tool.wheres
    doors_tool.wheres = lambda scene: previous(scene) | {x['home'] for x in inside + care} if scene == '1904' else previous(scene)
    door_data, errors = doors_tool.derive('1904')
    doors_tool.wheres = previous
    if errors:
        raise ValueError(errors)
    byhome = {x['structure']: x['doors'] for x in door_data['structures']}
    rings = scene_rings(door_data)
    walks = front_walks()
    roles = {x['person']: x.get('role') for x in catalog}
    taken = []
    for entry in inside + care:
        ds = byhome[entry['home']]
        entry['door'] = next((d for d in ds if d['id'] == entry['door']), ds[0])['id']
    # T-3553: a household takes turns out of its door (household_times), and those out together
    # stand apart (`near`).
    times, placed = {}, {}
    for door_id in sorted({x['door'] for x in inside}):
        members = [(x['person'], roles[x['person']], x.get('age_1904')) for x in inside if x['door'] == door_id]
        times.update(household_times(members))
    # The maids are placed first (T-3553), so the little paving before a door is theirs to sweep
    # and not already stood on by the rest of the household, who stand where they like.
    for entry in sorted(inside + care, key=lambda x: roles.get(x['person']) != 'maid'):
        ds = byhome[entry['home']]
        door = next(d for d in ds if d['id'] == entry['door'])
        if entry.get('care_only'):
            entry['day'] = [{'spans': [{'from': a, 'to': b, 'indoors': True, 'where': entry['home'], 'doing': doing} for a, b, doing in [(0, 7, 'sleeping in household care'), (7, 10, 'being fed and cared for'), (10, 12, 'playing quietly in household care'), (12, 15, 'being fed or taking a nap'), (15, 18, 'awake with a household caregiver'), (18, 24, 'receiving evening care or sleeping')]]}]
        else:
            pid = entry['person']
            near = [at for q, at in placed.items() if q[0] == door['id'] and meets(times[pid], times[q[1]])]
            entry['day'] = routine(pid, entry['home'], door, roles[pid], entry.get('age_1904'), rings,
                                   taken, walks.get(entry['home']) if door['id'].endswith(':front') else None,
                                   times[pid], near)
            placed[(door['id'], pid)] = taken[-1]
        entry.setdefault('routine_liberty', LIBERTY)
    # Keep the door compiler's canonical byte representation as well as its values.
    outputs['data/humans/doors_1904.json'] = json.dumps(door_data, indent=1) + '\n'
    outputs['data/humans/inside_1904.json'] = {'format': 'chicago4d_inside_only_v1', 'generated_by': 'tools/prairie_people.py',
        'doc': 'Prairie Avenue residents built near the visitor or on a door call; seasonal reconstructed days. Aliases, collective listings and absent former residents do not create duplicate actors. See prairie_1904.json for the complete roster. Infants have household care schedules and can be asked after at the door; they do not walk out independently.', 'people': inside, 'care': care}
    outputs['data/humans/prairie_1904.json'] = {'format': 'chicago4d_prairie_cast_v1', 'ticket': 'T-3548',
        'generated_by': 'tools/prairie_people.py', 'liberty': LIBERTY, 'people': catalog}
    outputs['data/humans/variation/dress_1904_prairie.json'] = {'format': 'chicago4d_human_dress_v1', 'scene': '1904',
        'ticket': 'T-3548', 'generated_by': 'tools/prairie_people.py', 'liberty': LIBERTY, 'persons': dresses}
    return outputs


def main():
    ap = argparse.ArgumentParser(description=__doc__); ap.add_argument('--check', action='store_true'); args = ap.parse_args()
    bad = []
    for rel, data in generate().items():
        text = data if isinstance(data, str) else json.dumps(data, indent=1, ensure_ascii=False) + '\n'
        path = ROOT / rel
        if args.check:
            if not path.exists() or path.read_text() != text:
                bad.append(rel)
        else:
            path.parent.mkdir(parents=True, exist_ok=True); path.write_text(text)
    if bad:
        raise SystemExit('FAIL Prairie people outputs stale: ' + ', '.join(bad))
    print('ok Prairie people outputs ' + ('reproduce' if args.check else 'written'))


if __name__ == '__main__':
    main()
