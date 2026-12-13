#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Roster identity, portrait and seasonal routine contract for Prairie Avenue."""
import json
import copy
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return json.loads((ROOT / path).read_text())


def main():
    people = read('data/sidecars/1904/people.json')['people']
    cast = read('data/humans/prairie_1904.json')['people']
    roster = read('data/humans/inside_1904.json')
    inside, care = roster['people'], roster['care']
    ids = {p['id'] for p in people}
    assert len(cast) == len(ids) and {p['person'] for p in cast} == ids
    assert len({p['person'] for p in inside}) == len(inside)
    active = {p['person'] for p in cast if p['status'] == 'ready'}
    assert active == {p['person'] for p in inside}
    for p in cast:
        if p['status'] in ('alias', 'collective', 'absent', 'household_care'):
            assert p['person'] not in active
        if p['status'] == 'alias':
            assert p['canonical'] in ids and p['canonical'] != p['person']
    doors = {d['id']: (s['structure'], d) for s in read('data/humans/doors_1904.json')['structures'] for d in s['doors']}
    # T-3553 (the owner, 2026-11-13: Find on Mrs. Grey landed him inside 2010 Prairie): a frame
    # house whose record hangs its front door on a block before the footprint (2000 and 2010
    # Prairie's front blocks) is entered there, and answered at the foot of its porch steps,
    # not on the footprint's front inside that block.
    import math
    for sid in ('house_2000_prairie', 'house_2010_prairie'):
        sc = read(f'data/sidecars/1904/{sid}.json')
        fh = sc['attributes']['frame_house']['value']
        block, wall = next((b, w) for b in fh['blocks'] for w in b['walls'] if w['side'] == 'east' and w.get('doors'))
        u, v = block['rect_uv'][2], block['rect_uv'][1] + wall['doors'][0]['centre_m']
        pl, door = sc['placement'], doors[sid + ':front'][1]
        th = math.radians(pl['rotation_deg'])
        leaf = (pl['local_e'] + u * math.cos(th) + v * math.sin(th), pl['local_n'] - u * math.sin(th) + v * math.cos(th))
        assert math.dist(leaf, (door['leaf']['local_e'], door['leaf']['local_n'])) < 0.05, f'{sid}: its door is on its front block'
        porch_foot_u = u + fh['porch']['depth_m'] + 1.0
        assert door['step']['local_e'] - pl['local_e'] > porch_foot_u, f'{sid}: answered before its porch steps'
    for p in inside:
        assert p['door'] in doors and doors[p['door']][0] == p['home']
        assert (ROOT / ('assets/humans/web/' + p['asset_id'] + '.lod0.glb')).exists(), p['asset_id']
        for day in p['day']:
            spans = day['spans']
            assert spans[0]['from'] == 0 and spans[-1]['to'] == 24
            assert all(a['to'] == b['from'] for a, b in zip(spans, spans[1:]))
            assert all(s['from'] < s['to'] for s in spans)
            assert any(not s['indoors'] for s in spans)
            assert any(s.get('activity') == 'talk' for s in spans)
        assert len(p['day']) == 3 and 'dates' not in p['day'][-1]
        winter = sum(s['to'] - s['from'] for s in p['day'][0]['spans'] if not s['indoors'])
        summer = sum(s['to'] - s['from'] for s in p['day'][-1]['spans'] if not s['indoors'])
        assert winter < summer
    young = [p for p in inside if p.get('age_1904', 18) < 18]
    assert len(young) == 35 and len(care) == 5
    assert not any(p['status'] == 'child_mesh_pending' for p in cast)
    byid = {p['person']: p for p in cast}
    # A fitted owner model remains a stand-in even without a colouring/clothes
    # override. A fit alone must not turn that model into a verified portrait.
    verified = {p['person_id'] for p in read('docs/RESEARCH/prairie-portraits-3546/portraits.json')['portraits']}
    for path in (ROOT / 'data/humans/variation/portraits').glob('pa1904_*.json'):
        rec = json.loads(path.read_text())
        pid = rec['person_id']
        if rec.get('stand_in') and pid not in verified and pid in byid:
            assert byid[pid]['portrait'] == 'stand_in', f'{pid}: owner model must not be labelled verified'
    for pid in verified:
        assert byid[pid]['portrait'] == 'verified', f'{pid}: keep its researched portrait classification'
    admission = read('data/humans/role_reviews/prairie_children_1904.json')
    assert admission['approval'] == 'Approve these five prototypes'
    roles = {r['asset_id'] for r in admission['roles']}
    axes = read('data/humans/variation/axes.json')['assets']
    for p in young + care:
        age = p['age_1904']
        assert p['caregivers'] and len(set(p['caregivers'])) == len(p['caregivers'])
        for aid in p['caregivers']:
            adult = byid[aid]
            assert adult['home'] == p['home'] and adult['status'] in ('ready', 'existing')
            assert adult['age_1904'] is None or adult['age_1904'] >= 18
        assert p['supervised'] == (age < 12)
        if p.get('care_only'):
            assert age < 2 and 'asset_id' not in p
            assert all(s['indoors'] and s['where'] == p['home'] for day in p['day'] for s in day['spans'])
            assert p['day'][0]['spans'][0]['from'] == 0 and p['day'][0]['spans'][-1]['to'] == 24
        else:
            assert p['asset_id'] in roles and axes[p['asset_id']]['age_drive'] is False
            assert ('toddler' in p['asset_id']) == (age < 5)
            assert p['asset_id'].startswith('teen_') == (age >= 12)
            assert 'office' not in json.dumps(p['day']) and 'business' not in json.dumps(p['day'])
            looks = read('data/humans/variation/looks/' + p['person'] + '.json')
            assert 'moustache' not in looks['hair']['facial']
            assert axes[p['asset_id']]['height_clip'][0] <= looks['height_scale'] <= axes[p['asset_id']]['height_clip'][1]
            assert p['role_review'] == 'data/humans/role_reviews/prairie_children_1904.json'
    for p in read('docs/RESEARCH/prairie-portraits-3546/portraits.json')['portraits']:
        assert p['person_id'] in ids
        portrait = read('data/humans/variation/portraits/' + p['person_id'] + '.json')
        actor = next((a for a in inside if a['person'] == p['person_id']), None)
        if actor:
            assert actor['asset_id'] == portrait['card']['body'], f"Portrait/body mismatch: {p['person_id']}"
        for k in ('portrait', 'model'):
            assert (ROOT / portrait['card'][k]).is_file()
    coverage = read('docs/RESEARCH/prairie-portraits-3546/search-coverage.json')
    # Every listed record is audited; a search failure must remain a failure.
    rows = coverage.get('people', coverage.get('results', []))
    assert len(rows) == len(ids), 'search coverage must include every card'
    # Regression for the canonical build's missing skin material, before Blender
    # starts: every child clothing palette must still bind the textured body.
    from human_child_1904 import ROLES, validate_palette
    for role, (_, _, kind) in ROLES.items():
        recipe = read(f'data/humans/recipes/{role}.json')
        validate_palette(recipe, kind)
        broken = copy.deepcopy(recipe)
        del broken['colors_linear_rgba']['skin']
        try:
            validate_palette(broken, kind)
        except ValueError:
            pass
        else:
            raise AssertionError(f'{role}: missing skin material was accepted')
    # T-3553 (owner, 2026-11-23, 1729 Prairie: Emma Scott stood inside the coachman): nobody's
    # outdoor place is another's; a whole household is out together for the evening talk.
    from prairie_people import APART_M
    places = sorted({(s['at']['local_e'], s['at']['local_n'], p['person']) for p in inside
                     for day in p.get('day') or [] for s in day['spans'] if not s['indoors'] and s.get('at')})
    shared = [(a[2], b[2]) for i, a in enumerate(places) for b in places[i + 1:]
              if a[2] != b[2] and abs(a[0] - b[0]) < APART_M and math.hypot(a[0] - b[0], a[1] - b[1]) < APART_M - .01]
    assert not shared, f'outdoor places shared: {shared[:5]}'
    # T-4176 (owner, 2026-12-12: "someone half in the bushes"): no day's place or walk's end stands
    # inside a front-yard shrub or a young yard tree's low crown (plant_rings).
    from prairie_people import plant_rings, STAND_M
    import prairie_barriers as pb
    plants = pb.Rings(plant_rings())
    in_plants = [(p['person'], q['local_e'], q['local_n']) for p in inside for day in p.get('day') or []
                 for s in day['spans'] if not s['indoors'] for q in (s.get('at'), s.get('to_point'))
                 if q and not plants.clear_point((q['local_e'], q['local_n']), STAND_M - .01)]
    assert not in_plants, f'standing in a shrub or tree: {in_plants[:5]}'
    # T-3553 (owner, 2026-12-04: "lots of maids sweeping the lawn which does not make sense"): every
    # place a day sweeps (where it stands, the spots it goes on to, the end of its walk) is on the
    # house's front walk or the public walk across its mouth, as built; most maids have one.
    from prairie_people import front_walks, paved_at
    walks, swept, lawn, maids = front_walks(), 0, [], set()
    for p in inside:
        for day in p['day']:
            for s in day['spans']:
                if s['indoors'] or not re.search(r'sweep|swept', s.get('doing', '')):
                    continue
                maids.add(p['person'])
                for q in [s['at'], *s.get('spots', []), *([s['to_point']] if s.get('to_point') else [])]:
                    swept += 1
                    if p['home'] not in walks or not paved_at(walks[p['home']], q['local_e'], q['local_n']):
                        lawn.append((p['person'], s['doing'], q['local_e'], q['local_n']))
    assert not lawn, f'swept off the paving: {lawn[:5]}'
    assert len(maids) >= 75, f'only {len(maids)} sweep their entrance'
    # T-3553 (owner, 2026-12-04, 1912 Prairie at 9:15 on 1 July: ten of one household at the front
    # gate at once, "sometimes it gets excessively crowded"): a household takes turns out of its
    # door, never more than OUT_AT_ONCE out before it at any quarter hour (a supervised child counts
    # with the adult who comes out with them), and nobody loses an outing for it.
    from prairie_people import OUT_AT_ONCE, SPREAD_M
    bydoor = {}
    for p in inside:
        bydoor.setdefault(p['door'], []).append(p)
    crowded, close, pairs = [], 0, 0
    for door, ps in bydoor.items():
        for si in range(3):
            for q in range(96):
                h = q / 4 + .01
                n = sum(2 if p.get('supervised') else 1 for p in ps for s in p['day'][si]['spans']
                        if not s['indoors'] and s['from'] <= h < s['to'])
                if n > OUT_AT_ONCE:
                    crowded.append((door, si, h, n))
            for i, a in enumerate(ps):
                for b in ps[i + 1:]:
                    for x in a['day'][si]['spans']:
                        for y in b['day'][si]['spans']:
                            if x['indoors'] or y['indoors'] or not (x['from'] < y['to'] and y['from'] < x['to']):
                                continue
                            pairs += 1
                            close += math.hypot(x['at']['local_e'] - y['at']['local_e'], x['at']['local_n'] - y['at']['local_n']) < SPREAD_M
    assert not crowded, f'more than {OUT_AT_ONCE} of a household out at once: {crowded[:5]}'
    for p in inside:
        for day in p['day']:
            outs = [s for s in day['spans'] if not s['indoors']]
            assert len(outs) == 3 and all(s['to'] - s['from'] >= .25 for s in outs), f"{p['person']}: an outing lost"
    # Those out together stand apart where their frontage has room (2,311 of 7,762 such pairs were
    # within SPREAD_M before; the rest are pinched frontages).
    assert close <= max(60, pairs // 50), f'{close} of {pairs} household pairs out together stand within {SPREAD_M} m'
    print(f'ok Prairie Avenue: {len(ids)} cards, {len(inside)} distinct lazy residents, complete seasonal days and canonical doors; '
          f'{len(maids)} sweep {swept} places, all paved; at most {OUT_AT_ONCE} of a household out at once, '
          f'{close} of {pairs} out together within {SPREAD_M} m')


if __name__ == '__main__':
    main()
