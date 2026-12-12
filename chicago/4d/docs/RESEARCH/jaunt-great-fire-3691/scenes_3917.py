# SPDX-License-Identifier: GPL-3.0-or-later
"""T-3917: the Great Fire jaunt's two Monday scenes the accounts set where no stop stood (build.py
calls these with itself, `B`, for its helpers: mark, hd, crowd, draw_back, clearance, the wardrobes).

  The sands (07:00)       Judge Lambert Tree on the vacant grounds at the foot of Erie Street
                          (Andreas II p. 744): the piles of goods on the sand alight, and "the lake
                          was lined with people who were standing in the water at various depths,
                          from their knees to their waists, all with their backs to the storm of
                          fire"; horses driven into the lake, people up on the wagons.
  Harrison Street (10:00) the powder (Andreas II pp. 739-740): the corner house at State Street and
                          the double brick beside it already down, the small frame house by the
                          Wabash Avenue Methodist Church alight, kegs set against it and the men
                          running back, the crowd stepping back, and the house going up.

Who stands where, how deep, which way each turns, the team and its riders, the piles and which are
alight, the kegs and the second the house goes are the staging's (L-1871-fire-night-3814).
"""
import math

# ── the sands ─────────────────────────────────────────────────────────────────────────────────
SANDS = 'fire_the_sands'
SANDS_STAND, SANDS_TARGET = (1438.0, 838.0), (1452.0, 880.0)
# Where the 1871 terrain meets the lake (surface 0 m) along this shore, read from the published
# scene (terrain surfaceHeight sampled every 4 m east at these norths, 2026-12-04): local north ->
# east of the water's edge. The bank is the scene's: sand falling about 3 m to the water in 10 m.
WATERLINE = [(820.0, 1463.8), (850.0, 1449.6), (880.0, 1435.5), (910.0, 1420.6), (940.0, 1407.3)]
# The lake lies this way from the shore (the shore runs 334.8 degrees here).
OUT_DEG = 64.8


def edge(n):
    """The water's edge (east) at north `n`, read along WATERLINE."""
    for (n0, e0), (n1, e1) in zip(WATERLINE, WATERLINE[1:]):
        if n0 <= n <= n1:
            return e0 + (e1 - e0) * (n - n0) / (n1 - n0)
    raise ValueError(f'north {n} is off the read shore')


def shore(n, d):
    """The mark `d` m out into the lake (less than 0: up the sand) from the water's edge at north `n`."""
    u = math.radians(OUT_DEG)
    return [round(edge(n) + d * math.sin(u), 2), round(n + d * math.cos(u), 2)]


def depth(d, child=False):
    """How deep the water is where one stands `d` m out (Tree: "from their knees to their waists");
    the scene's own bed falls faster than this, so the depth is the staging's, not the terrain's."""
    return round(min(0.55, 0.38 + 0.04 * d) if child else min(1.05, 0.45 + 0.055 * d), 2)


# (north, metres out, who, look-back second or None, tier)
IN_THE_WATER = [
    (842, 3.0, 'm', 9.0, None), (847, 6.5, 'w', None, None), (853, 2.2, 'c', None, None), (858, 9.0, 'm', 21.0, None),
    (864, 4.0, 'w', 14.0, None), (876, 11.5, 'm', None, 'desktop'), (880, 3.2, 'w', None, None), (886, 7.0, 'm', 27.0, None),
    (893, 2.6, 'c', None, 'desktop'), (900, 5.5, 'w', 17.0, None), (908, 9.5, 'm', None, 'desktop'), (918, 4.0, 'w', None, 'desktop'),
]
SANDS_TEAM = 'grocer_wagon_lake_street_1871'
SANDS_TEAM_AT = (868.0, 8.0)       # north, metres out (the team's root; its horses farther out)
SANDS_TEAM_WADE = 0.8


def sands_cast(B):
    pools = {'m': B.MEN, 'w': B.WOMEN, 'c': B.CHILDREN}
    words = {'m': 'A man', 'w': 'A woman', 'c': 'A child'}
    cast = []
    for i, (n, d, who, back, tier) in enumerate(IN_THE_WATER):
        h = round((OUT_DEG + (7 if i % 2 else -6)) % 360, 1)
        beats = []
        if back is not None:
            # A look back over the shoulder at the fire, and away from it again.
            beats = [{'t': back, 'heading': round((h + (38 if i % 2 else -38)) % 360, 1)}, {'t': back + 4.5, 'heading': h}]
        entry = {'extra': f'{SANDS}_wade_{i}', 'dress': pools[who][(i * 3 + 1) % len(pools[who])],
                 'name': f'{words[who]} standing in the lake (unnamed)', 'at': shore(n, d), 'heading': h,
                 'wade': depth(d, who == 'c'), **({'beats': beats} if beats else {}), **({'tier': tier} if tier else {})}
        cast.append(entry)
    # Up on the wagon in the water, its two riders on its bed facing out with the horses.
    for i, (x, z, who) in enumerate([(0.32, -0.55, 'w'), (-0.3, -0.1, 'c')]):
        cast.append({'extra': f'{SANDS}_wagon_{i}', 'dress': pools[who][(i + 2) % len(pools[who])],
                     'name': f'{words[who]} up on a wagon in the lake (unnamed)', 'at': shore(SANDS_TEAM_AT[0], SANDS_TEAM_AT[1]),
                     'heading': OUT_DEG, 'ride': {'team': SANDS_TEAM, 'seat': [x, 0.955, z]}})
    # On the sand: a girl with her shawl over a bird cage, a mother by her goods, a man looking back.
    on_sand = [
        {'extra': f'{SANDS}_sand_0', 'dress': B.CHILDREN[1], 'name': 'A girl with her canary in a cage (unnamed)',
         'at': shore(846, -4.5), 'heading': OUT_DEG, 'carry': 'birdcage'},
        {'extra': f'{SANDS}_sand_1', 'dress': B.WOMEN[0], 'name': 'A woman by her family\'s goods (unnamed)',
         'at': shore(861, -9.0), 'heading': round((OUT_DEG + 20) % 360, 1), 'pose': 'crouch'},
        {'extra': f'{SANDS}_sand_2', 'dress': B.MEN[1], 'name': 'A man looking back at the fire (unnamed)',
         'at': shore(872, -13.0), 'heading': 228.0},
    ]
    cast += on_sand
    # Families still coming down the sand to the water with what they carried.
    for i, (n, d0, d1, t, who, carry) in enumerate([(838, -34.0, -3.0, 1.0, 'w', 'featherbed'), (856, -36.0, -3.5, 4.0, 'm', 'trunk'),
                                                    (884, -32.0, -3.0, 7.0, 'm', 'bundle'), (902, -30.0, -2.8, 10.0, 'w', 'shawl_bundle')]):
        start, end = shore(n, d0), shore(n + 2.0, d1)
        assert B.clearance(start) >= 1.5, (i, start)
        cast.append({'extra': f'{SANDS}_flee_{i}', 'dress': pools[who][(i * 2 + 3) % len(pools[who])],
                     'name': f'{words[who]} coming down to the water (unnamed)', 'at': start, 'heading': B.hd(start, end), 'carry': carry,
                     'beats': [{'t': t, 'walk': [end], 'pace': 'hurry'}, {'t': t + 22.0, 'heading': OUT_DEG}],
                     **({'tier': 'desktop'} if i >= 2 else {})})
    return cast


def sands_teams(B):
    at = shore(*SANDS_TEAM_AT)
    return [{'team': SANDS_TEAM, 'at': at, 'heading': OUT_DEG, 'wade': SANDS_TEAM_WADE, 'load': 'load_household'}]


def sands_props(B):
    """The piles on the sand "at short intervals" (Tree), two of them alight."""
    piles = []
    for k, (n, d, burning) in enumerate([(852, -10.0, True), (862, -13.0, False), (872, -16.0, True), (892, -10.0, False), (912, -13.5, True), (926, -8.5, False)]):
        for j, (kind, du, dn, h) in enumerate([('featherbed', 0.0, 0.0, 30.0), ('trunk', 1.2, 0.9, 110.0), ('chair', -1.0, 1.1, 200.0), ('bundle', 0.6, -1.1, 0.0)]):
            if (k + j) % 4 == 3:
                continue
            p = shore(n + dn, d + du)
            piles.append({'kind': kind, 'at': p, 'heading': h, **({'burning': True} if burning and j < 2 else {})})
    return piles


# ── Harrison Street ───────────────────────────────────────────────────────────────────────────
HARRISON = 'fire_harrison_wabash'
HARRISON_STAND, HARRISON_TARGET = (885.0, -1384.5), (905.0, -1352.0)
# The 1871 town's houses on the north side of Harrison Street that the account's three are
# (data/fire/1871.json `blasts`): the corner at State Street, gone before the hour; the double
# brick, whose lot against the church the town does not draw; and the small frame, drawn as the
# cottage next east of the corner, which the stage blows up at BLAST_T.
BY_CHURCH = 'context1871_core_0088_000_n_06'
# T-4171 (PR 2681's leftover: "the idle engines at Harrison Street"): "Only two engines were in that
# section of the city, and these were powerless from want of water" (claim 'harrison-powder'). The two
# stand idle, no suction on and no line out: one on State Street just south of the corner, one at
# the south kerb of Harrison east of the stand, each its driver up on the box and its men standing by
# watching the house go. Which engines, the town teams the stage dresses as them, where they stand
# and their crews are the staging's (L-1871-firemen-3830).
IDLE_ENGINES = [('livery_wagon_south_wabash_1871', (851.0, -1388.0), 0.0), ('grocer_wagon_twelfth_1871', (910.0, -1380.5), 270.0)]
FIREMAN = 'anonymous_working_driver_1904'
BLAST_T = 26.0
POWDER_TEAM = 'express_wagon_south_clark_1871'
KEGS = [(893.7, -1357.9), (895.1, -1358.1), (896.5, -1357.9)]


def harrison_cast(B):
    cast = B.crowd(HARRISON, [(1, -8, 'm'), (2, -3, 'm'), (1, 3, 'w'), (3, 8, 'm'), (0, 11, 'c', None, 'd')], [], 12)
    cast = B.draw_back(cast, HARRISON, BLAST_T - 3.5, by=4.0)
    # The two men at the kegs against the burning house: stooped over them, then up and running back
    # down Harrison Street toward State, and turning to watch it go.
    for i, (at, to) in enumerate([((893.0, -1359.8), (877.0, -1379.0)), ((896.8, -1360.0), (880.5, -1381.0))]):
        at, to = [at[0], at[1]], [to[0], to[1]]
        mid = [round((at[0] + to[0]) / 2 + (1.2 if i else -1.2), 2), round((at[1] + to[1]) / 2, 2)]
        for p in (mid, to):
            assert B.clearance(p) >= 1.5, (i, p, round(B.clearance(p), 2))
        cast.append({'extra': f'{HARRISON}_powder_{i}', 'dress': B.MEN[(i * 2 + 1) % len(B.MEN)],
                     'name': 'A man laying the powder (unnamed)', 'at': at, 'heading': 0.0, 'pose': 'crouch',
                     'beats': [{'t': 7.5 + i * 0.8, 'pose': 'stand'}, {'t': 8.2 + i * 0.8, 'walk': [mid, to], 'pace': 'run'},
                               {'t': 19.0, 'heading': B.hd(to, (895.5, -1348.5))}]})
    return cast + idle_crews(B)


def _off(at, heading, ahead, right):
    """A point `ahead` m along `heading` from `at` and `right` m to its right."""
    h = math.radians(heading)
    return [round(at[0] + ahead * math.sin(h) + right * math.cos(h), 2), round(at[1] + ahead * math.cos(h) - right * math.sin(h), 2)]


def idle_crews(B):
    """T-4171: the two idle engines' men: the driver up on the box, the engineer at the boiler's
    back and two firemen at the kerb side, all turned to the house the powder is set against."""
    house = (895.5, -1348.5)
    about = 'A man of one of the "only two engines" there, "powerless from want of water" (Andreas, vol. 2, p. 739); unnamed, his place reconstructed.'
    cast = []
    for k, (team, at, heading) in enumerate(IDLE_ENGINES):
        side = 1 if heading == 0.0 else -1          # the kerb: east of State Street, south of Harrison
        crew = lambda key, name, p, **kw: {'extra': f'{HARRISON}_engine{k}_{key}', 'dress': FIREMAN, 'wear': 'fireman_1871',
                                          'name': name, 'about': about, 'at': p, **kw}
        cast.append(crew('driver', 'The engine\'s driver (unnamed)', list(at), heading=heading, ride={'team': team, 'seat': [0.2, 1.49, 1.16], 'heading': 0.0}))
        for key, name, p in [('engineer', 'The engine\'s engineer (unnamed)', _off(at, heading, -2.3, 0.4 * side)),
                             ('fireman_a', 'A fireman standing by his engine (unnamed)', _off(at, heading, 0.6, 2.4 * side)),
                             ('fireman_b', 'A fireman standing by his engine (unnamed)', _off(at, heading, -1.4, 2.6 * side))]:
            assert B.clearance(p) >= 1.2, (key, p, round(B.clearance(p), 2))
            cast.append(crew(key, name, p, heading=round(B.hd(p, house), 1), pose='stand'))
    return cast


def harrison_teams(B):
    # The square box-wagon with the powder stands in the roadway before the house, and is driven off
    # east toward Wabash Avenue, out of the way, before it goes up.
    # T-4171: the two engines without water stand idle (no `working`, no suction, no line).
    return [{'team': POWDER_TEAM, 'at': [906.0, -1374.2], 'heading': 90.0, 'load': 'load_powder',
             'beats': [{'t': 3.0, 'walk': [[988.0, -1372.6]], 'pace': 'brisk'}]}] + \
        [{'team': team, 'at': list(at), 'heading': heading, 'body': 'steamer'} for team, at, heading in IDLE_ENGINES]


def harrison_props(B):
    return [{'kind': 'keg', 'at': [e, n], 'heading': 90.0 + 25.0 * i, 'until': BLAST_T} for i, (e, n) in enumerate(KEGS)]


def harrison_blasts(B):
    return [{'t': BLAST_T, 'building': BY_CHURCH}]
