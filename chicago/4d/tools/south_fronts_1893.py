"""Southern street walls from registered atlas intervals and independent address controls."""
import csv
from collections import defaultdict
from datetime import date
from math import hypot
from pathlib import Path
from statistics import median

from shapely.geometry import Polygon, box

from structure_timeline import DATA, read, reviewed_structures, status

SURVEY = DATA.parent / 'docs/RESEARCH/worlds-fairs/1893/downtown'
ATLAS = 'greeley_carlson_1891_92_volume_1'
CHURCH = 'plymouth_congregational_church_1871'
# Frontage and depth in feet. Haven uses the Board's 1885 report, p. 104.
DIMENSIONS = {
    'haven_school': (84, 132),
    'kimball': (80, 160), 'bordeaux': (60, 120), 'manual_training': (60, 160),
    'stamford': (100, 171), 'imperial': (100, 135), 'martinette': (50, 100),
    'brown_exhibit': (75, 80), 'veterans': (80, 100), 'dearborn_hotel': (100, 116)
}
# Metres. The atlas locates these sites but the exact outlines are estimates.
ESTIMATES = {
    'panorama_west': (40, 40), 'panorama_east': (40, 40),
    'libby_prison': (42, 45), 'ludington': (28, 36),
    'grace_episcopal': (21, 39), 'wabash_methodist': (25, 37),
    'clinton': (24, 26), 'railroad_chapel': (18, 27), 'libby_hotel': (17, 31),
}


def read_table(name):
    with (SURVEY / ('south_' + name + '.csv')).open(encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f))


def house_scales():
    """Use neighboring models for size only. No identity is inferred from proximity."""
    earlier = [r for r in read(DATA/'context/1871.json')['buildings']
               if 690 < r['e'] < 1220 and -2945 < r['n'] < -1235
               and r['kit'] not in ('stable', 'frame_shop') and not r['kit'].startswith('commercial')]
    later = read(DATA/'context/1904.json')
    rows = [r for r in later['buildings']
            if later['enums']['rule'][r[12]] == 'dwelling_masonry'
            and later['enums']['src'][r[11]] in later['sheet_sources']]
    # Traced Prairie lots may face either way. The shorter dimension is a
    # frontage proxy here. Never import the projected 1904 blocks or residents.
    return ((median(r['width_m'] for r in earlier), median(r['depth_m'] for r in earlier)),
            (median(min(r[3:5]) for r in rows), median(max(r[3:5]) for r in rows)))


def church_plan():
    review = reviewed_structures()[CHURCH]
    phase, = read(DATA/'structures'/f'{CHURCH}.json')['phases']
    if (review['july_1893'] != 'context' or
            status(phase['documented_range'], date(1893, 7, 1), review) != 'same building, check appearance'):
        raise ValueError('Review the Plymouth to St Mary’s conversion before reuse')
    x, y, u, v = Polygon(phase['footprint']['polygon']).bounds
    return (v-y, u-x), review['sources']


def _key(row):
    return tuple(row[k] for k in ('street', 'side', 'from_street', 'to_street'))


def _gaps(start, end, exclusions):
    for lo, hi in sorted(exclusions):
        if lo > start and start < end:
            yield start, min(lo, end)
        start = max(start, hi)
    if start < end:
        yield start, end


def _address_lots(controls, start, end, blocked, church):
    """Reserve the widths in street-number order. Positions are approximate.
    Pack back from the far corner first so a wider corner site always fits.
    """
    intervals = list(_gaps(start, end, blocked))
    groups = defaultdict(list)
    for row in controls:
        name = row['id']
        t = start + float(row['position'])*(end-start)
        if name == 'st_marys':
            width, depth = church
        elif name in DIMENSIONS:
            width, depth = (feet*.3048 for feet in DIMENSIONS[name])
        else:
            default = (6.4, 22) if row['kind'] == 'house' else (12, 27)
            width, depth = ESTIMATES.get(name, default)
        interval = min(intervals, key=lambda span: max(span[0]-t, t-span[1], 0))
        groups[interval].append((row, t, width, depth))

    for (lo, hi), lots in groups.items():
        positions = []
        for row, t, width, depth in reversed(lots):
            latest = hi-width
            positions.append((row, t, width, depth, latest))
            hi = latest-.25
        for row, t, width, depth, latest in reversed(positions):
            a = max(lo, min(latest, t-width/2))
            if a > latest+.001 or abs(a+width/2-t) > max(width/2+.1, 12):
                raise ValueError(f"{row['id']} needs a better location on {_key(row)}")
            yield row, a, a+width, depth
            lo = a+width+.25


def south_fronts(nodes, land_box, water, roads, northern, terminal):
    sizes = house_scales()
    church, evidence = church_plan()
    named = defaultdict(list)
    for row in read_table('addresses'):
        named[_key(row)].append(row)
    result = []
    east, north = terminal['e'], terminal['n']
    barriers = [box(east-17, north-terminal['length_m'], east+21, north+1)]
    barriers.extend(Polygon(site['pts']) for site in northern if site['n'] < -1170)
    for block in read_table('blocks'):
        key = _key(block)
        street, side, first, last = key
        x, y = nodes[first][street]
        dx, dy = (end-start for start, end in zip((x,y), nodes[last][street]))
        length = hypot(dx, dy)
        dx, dy = dx/length, dy/length
        curb = 14.5 if street == 'Michigan' else 11
        face = 1 if side == 'W' else 3
        start, end = 10.5, length-10.5
        # The Auditorium Extension already turns the Michigan corner.
        blocked = [(0, 86)] if key == ('Michigan','W','Congress','Harrison') else []
        park_place = key == ('Michigan', 'E', 'Harmon', 'Twelfth')
        if first == 'Fourteenth':
            blocked.append((length*.835, length*.89))
            if street == 'Michigan' and side == 'W':
                blocked.append((length*.82, length))
            if street == 'Michigan' and side == 'E':
                # Hold the former synagogue site until its status is resolved.
                blocked.append((start+.37*(end-start), start+.42*(end-start)))
        if park_place:
            curb += 30*.3048

        def project(t, u):
            return [round(x+t*dx-u*dy,3), round(y+t*dy+u*dx,3)]

        def place(a, b, depth, kind, levels, identifier, reading=None, recess=None):
            setback = curb + (recess if recess is not None else 1.3 if kind == 'house' else 0)
            left, right = (setback, setback+depth) if side == 'E' else (-setback-depth, -setback)
            pts = [project(b,left), project(b,right), project(a,right), project(a,left)]
            outline = Polygon(pts)
            if not land_box.covers(outline) or water.intersects(outline) or roads.distance(outline) < 1.8:
                raise ValueError(f'{identifier} leaves dry lots on {key}: {outline.bounds}')
            if any(outline.intersects(other) for other in barriers):
                raise ValueError(f'{identifier} overlaps another site on {key}: {outline.bounds}')
            barriers.append(outline)
            faces = [face]
            if a <= start+1: faces.append(2)
            if b >= end-1: faces.append(0)
            if park_place:
                faces = [2] if levels == 2 and a < start+.8*(end-start) else faces
            label = f"{street} {'Street' if street == 'State' else 'Avenue'} · {kind}"
            sources = [ATLAS]
            note = f"Atlas section {block['section']}. {block['note']} The individual divisions and elevations are estimates."
            style = 'brick'
            h = 4.4 + 3.55*(levels-1)
            if kind == 'house':
                h = 1.1 + 3.45*levels
                style = ('hip','brick','mansard','gable','stone')[round(a*2+x)%5]
            elif kind in ('hotel','office'):
                style = 'stone'
            elif kind == 'church':
                h, style = 12.7, 'gable'
            extra = {}
            if reading:
                label = reading['label']
                note = f"{reading['note']} {reading['locator']}. The exterior is reconstructed."
                sources.append(reading['source_id'])
                sources.extend(reading.get('additional_sources','').split())
                if reading['height_m']:
                    h = float(reading['height_m'])
                if reading['sign']:
                    extra['sign'] = reading['sign']
                if identifier == 'st_marys':
                    sources.extend(evidence)
                    extra['structure_id'] = CHURCH
            result.append(dict(id='south_1893_'+identifier, label=label, note=note, confidence='reconstructed',
                               source_ids=list(dict.fromkeys(sources)), e=round(outline.centroid.x,3),
                               n=round(outline.centroid.y,3), pts=pts, faces=faces, kind=kind,
                               stories=levels, height_m=round(h,3), style=style, **extra))

        controls = sorted(named.pop(key, []), key=lambda r: float(r['position']))
        for row, a, b, depth in _address_lots(controls, start, end, blocked, church):
            levels = int(row['stories'] or (8 if row['id'] == 'ludington' else 6 if row['kind'] == 'hotel' else 3))
            # Atlas §13 puts the school about 19 feet back from its lot line.
            # Leave passage to the side door within the compressed block.
            school = row['id'] == 'haven_school'
            recess = 5.7 if school else None
            place(a,b,depth,row['kind'],levels,row['id'],row,recess)
            yard = 5.2 if school else .35
            blocked.append((a-yard,b+yard))

        # The percent intervals describe groups of adjacent lots, not an
        # exact count of owners. Open intervals and narrow slivers stay empty.
        low = start
        for i, token in enumerate(block['pattern'].split()):
            pct, floors, kind = token.split(':')
            high = start + int(pct)/100*(end-start)
            if not low < high <= end+.001 or (kind=='open') != (int(floors)==0):
                raise ValueError(f'Invalid atlas reading {key}: {token}')
            if kind != 'open':
                for j,(a,b) in enumerate(_gaps(low,high,blocked)):
                    if b-a < 5.8:
                        continue
                    module, depth = sizes[i%2] if kind=='house' else (15, 24)
                    recess = None
                    if park_place:
                        module, depth, recess = length, (48 if i == 1 else 65)*.3048, 0
                    elif kind == 'industry':
                        module, depth = 65, 35
                        if street == 'State' and side == 'W' and floors == '1':
                            if first == 'Twelfth':
                                module, depth, recess = length, 50*.3048, 22*.3048
                            elif first == 'Fourteenth' and i == 0:
                                module, depth, recess = length, 40*.3048, 30*.3048
                    count = max(1, round((b-a)/(module+1.2)))
                    span = (b-a)/count
                    for q in range(count):
                        gap = .83 if kind=='house' and span>8 else .19
                        identifier = f"{street}_{side}_{first}_{i}_{j}_{q}".lower()
                        place(a+span*q+gap,a+span*(q+1)-gap,depth,kind,int(floors),identifier,recess=recess)
            low = high
        if abs(low-end) > .001:
            raise ValueError(f'Incomplete block reading {key}')
    if named:
        raise ValueError(f'Addresses with no corresponding block {list(named)}')
    return result
