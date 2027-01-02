"""T-4262. Fit the 1893 guide's corner readings to the registered streets."""
import csv
from math import dist
from pathlib import Path

from shapely.geometry import Polygon, box

READINGS = Path(__file__).resolve().parents[1] / 'docs/RESEARCH/worlds-fairs/1893/downtown/frontages.csv'
STREETS = ['Dearborn', 'State', 'Wabash', 'Michigan']
CROSS = ['South Water', 'Lake', 'Randolph', 'Washington', 'Madison', 'Monroe', 'Adams', 'Jackson',
         'Van Buren', 'Congress']
SOURCES = ['rand_mcnally_1893_downtown_views', 'rm_1892_chicago_ne']
ATLAS = 'greeley_carlson_1891_92_volume_1'
BLUE_BOOK = 'blue_book_1893_downtown_addresses'
PHONE = 'chicago_telephone_1892_downtown'
EVIDENCE = {
    'blue_book': BLUE_BOOK, 'telephone': PHONE,
    'hill': 'hill_1892_chicago_hotels', 'flinn': 'flinn_chicago_1893_city',
    'lakeside': 'lakeside_1892_downtown',
    'industrial': 'industrial_chicago_1891_rebuilding',
    'pictorial': 'rand_mcnally_pictorial_1893_commercial_streets',
    'marquis': 'marquis_business_directory_1886_87_downtown',
    'blue_book_1892': 'blue_book_1892_downtown_addresses',
    'handy': 'rand_mcnally_handy_1893_downtown',
    'select_1889': 'select_chicago_1889_downtown',
    'page_block': 'page_block_wabash_1873',
    'state_lease': 'tribune_1890_gossage_lease',
    'authentic_1893': 'authentic_guide_1893_business_blocks',
    'dore': 'dore_block_1893_state_madison',
    'blue_book_1894': 'blue_book_1894_downtown_addresses',
    'robinson': 'robinson_chicago_1886_commercial_blocks',
    'booksellers': 'booksellers_row_state_1872_86',
    'boyce_block': 'boyce_state_madison_1872',
    'robinson_1886': 'robinson_chicago_1886_van_buren',
    # The 1906 survey checks lot boundaries and replacements only.
    'sanborn': 'sanborn_1906_chicago_v1s_downtown',
}
FT = .3048

# Consecutive selections within one shell. The side order follows pts
# (south, east, north, west). Only these shared edges omit the setback.
PARTITIONS = {
    'beach': {1: 'front_2_0_n_1_1'},
    'front_2_0_n_1_1': {3: 'beach'},
    'mccormick_lake': {2: 'front_2_0_e_6_1'},
    'front_2_0_e_6_1': {0: 'mccormick_lake'},
    'front_2_3_s_2_1': {1: 'front_2_3_s_3_1'},
    'front_2_3_s_3_1': {3: 'front_2_3_s_2_1', 1: 'front_2_3_e_7_0'},
    'front_2_3_e_7_0': {3: 'front_2_3_s_3_1'},
}


def _read(name):
    with READINGS.with_name(name).open(encoding='utf-8') as stream:
        return list(csv.DictReader(stream))


def _lots(row, width, depth):
    """Guide dimensions in feet. Local x runs east and y south within each block."""
    key = row['key']
    w = float(row['east_west_ft'] or 0)*FT
    d = float(row['north_south_ft'])*FT
    # Plate 125. The old store and the steel extension meet along Washington.
    # Their combined 340 ft and the sum of the two Randolph–Washington fronts
    # cannot both be laid off on this registration. Preserve their junctions.
    if key == 'field_state':
        w, d = .61*width, depth*260/385
    if key == 'field_wabash':
        w = .39*width
    if key == 'central_music':
        d = depth*125/385
    # Section 5, block 7. The rest of the McCormick wall is the
    # independently selectable no. 63, on lot 18 north of lots 19–22.
    if key == 'mccormick_lake':
        d = .30*depth
    if key in ('palmer', 'leader'):
        d *= depth/(415*FT)
    # Fit the three adjoining hotels along the lake. Keep the Leiter
    # store's full State frontage between Van Buren and Congress.
    if key in ('leland', 'richelieu', 'victoria'):
        d *= depth/(387*FT)
    if key == 'commercial_hotel':
        w = min(w, width)
    if key == 'auditorium_wing':
        w = 100*FT
    if key in ('leiter','monadnock'):
        d = depth
    x = 0 if 'E' in row['corner'] else width-w
    y = 0 if 'S' in row['corner'] else depth-d
    # Section 5, block 14. The Venetian abuts the 90-foot Columbus Memorial.
    if key == 'venetian':
        x = 90*FT
    # Section 9, block 6. The two Wabash buildings are separated by
    # a two-storey storefront at no. 225. Keep both guide frontages.
    if key == 'organ':
        y = .42*depth
    if key == 'casino':
        y = .68*depth
    if key == 'richelieu':
        y = depth*160/387  # immediately south of Leland
    if key == 'unity':
        y = (depth-d)/2
    # Mid-block positions come from sections 9 and 32. The guide gives
    # building dimensions, the atlas gives the street order and alleys.
    if key == 'adams_express':
        y = 90*FT
        d = min(d, depth-290*FT)
    if key == 'temple_court':
        y = .46*depth-d
    if key == 'boylston':
        y = .39*depth
    if key == 'kimball':
        y = .11*depth
    if key == 'auditorium_wing':
        y = 178*FT
    if key == 'studebaker':
        y = 83*FT
    if key == 'cyclorama':
        y = .28*depth+80*FT
    if key == 'athletic':
        y = .28*depth
    return (x, y, x+w, y+d)


def compile_fronts(streets, land_box, water, road_bands):
    nodes = {f['properties']['street']: f['geometry']['coordinates']
             for f in streets['features'] if f['properties']['street'] in CROSS}
    walls = {(-1 if r['west']=='Dearborn west' else STREETS.index(r['west']), CROSS.index(r['north'])): r for r in _read('street_walls.csv')}
    entries = {row['key']: row for row in _read('directory.csv')}
    survey = {}
    columns = {'front', 'profile', 'style', 'label', 'note', 'guide'} | EVIDENCE.keys()
    for row in _read('survey.csv'):
        key = row['front']
        if key in survey or not row['label'] or not row['profile']:
            raise ValueError(f'Bad survey entry {key}')
        unknown = row.keys() - columns
        if unknown:
            raise ValueError(f'Unregistered survey evidence at {key}: {unknown}')
        survey[key] = row
    blocks = {k: [] for k in walls}
    for row in _read('frontages.csv'):
        col = STREETS.index(row['street']) - int('W' in row['corner'])
        band = CROSS.index(row['cross']) - int('N' in row['corner'])
        blocks.setdefault((col, band), []).append(row)
    out = []
    for (col, band), records in sorted(blocks.items()):
        top = nodes[CROSS[band]]
        if col == -1:
            # A depth-limited strip along the western boundary. Do not invent
            # a continuation of the street grid west of the project terrain.
            ne, se = top[0], nodes[CROSS[band+1]][0]
            nw, sw = [ne[0]-58,ne[1]], [se[0]-58,se[1]]
        elif band == CROSS.index('Congress'):
            # The Auditorium Extension fronts the south edge of Congress.
            # Extrapolate the Van Buren axes only far enough for its south wing.
            nw, ne = top[-2:]
            sw, se = [[2*p-q for p,q in zip(a,b)] for a,b in zip((nw,ne), nodes['Van Buren'][-2:])]
        else:
            bottom = nodes[CROSS[band+1]]
            nw, ne = top[col:col+2]
            # Congress begins at State while the other bands begin at Dearborn.
            index = col-(len(top)-len(bottom))
            sw, se = bottom[index:index+2]
        left, right = (13 if col == 1 else 11), (13 if col == 0 else 11)
        full_w = (dist(nw, ne)+dist(sw, se))/2
        full_d = (dist(nw, sw)+dist(ne, se))/2
        width, depth = full_w-left-right, full_d-22
        def local(x, y):
            u, v = (x+left)/full_w, (y+11)/full_d
            return [round((1-v)*((1-u)*a+u*b)+v*((1-u)*c+u*d), 3)
                    for a, b, c, d in zip(nw, ne, sw, se)]
        parcels = []
        def add(key, bounds, label, story, height, style, note, pages, named, extra=()):
            a, b, c, d = bounds
            if min(a, b, width-c, depth-d) < -1e-5:
                raise ValueError(f'{key}: outside block')
            # Leave a narrow seam between adjacent cornices. Corners turn
            # their window rows on both streets. Blank party walls face in.
            west, east, north, south = a < .01, c > width-.01, b < .01, d > depth-.01
            faces = [i for i, on_street in enumerate([south, east, north, west]) if on_street]
            shared = PARTITIONS.get(key, {})
            s, e, n, w = (0 if i in shared else .11 for i in range(4))
            a, b, c, d = a+w, b+n, c-e, d-s
            rect = box(a,b,c,d)
            for other, lot in parcels:
                if other in shared.values() and lot.touches(rect):
                    continue
                if lot.intersects(rect):
                    raise ValueError(f'{key} overlaps {other}')
            parcels.append((key, rect))
            pts = [local(a,d),local(c,d),local(c,b),local(a,b)]
            poly = Polygon(pts)
            if not poly.is_valid or not land_box.covers(poly) or water.intersects(poly) or road_bands.distance(poly)<3:
                raise ValueError(f'{key}: unsafe frontage')
            out.append(dict(id='downtown_1893_'+key, label=label, note=note,
                            confidence='reconstructed' if named else 'conjectural',
                            source_ids=[*SOURCES, ATLAS, *extra], guide_pages=pages,
                            e=round(poly.centroid.x,3), n=round(poly.centroid.y,3),
                            pts=pts, faces=faces, stories=story, height_m=round(height,3), style=style))

            if shared:
                out[-1]['partitions'] = sorted(shared)

        for row in records:
            floors = int(row['stories'])
            height = float(row['height_ft'])*FT if row['height_ft'] else 4.5+3.65*(floors-1)
            extra = []
            if row['key'] in {'boylston','kimball','dickey','inter_ocean','first_national','hartford','monadnock',
                              'venetian','organ'}:
                extra.append(BLUE_BOOK)
            if row['key'] in {'adams_express','standard_oil'}:
                extra.append(PHONE)
            if row['key'] == 'mccormick_lake':
                extra.extend([PHONE, EVIDENCE['industrial'], EVIDENCE['lakeside']])
            add(row['key'], _lots(row,width,depth), row['label'], floors, height, row['style'],
                row['reading']+' The footprint and detailing are approximate.', row['pages'], True, extra)


        # Section intervals run north to south (W/E) or west to east (N/S).
        # Occupied corners take precedence, followed by the avenue frontage.
        wall = walls.get((col, band))
        if not wall:
            continue
        locator = f"Atlas section {wall['section']}, block {wall['block']}."
        for edge in 'WENS':
            vertical = edge in 'WE'
            side = 22 if vertical else 20
            # Keep the split addresses on the same rear wall as the
            # corner. Trim the initial strip too, so no other lot masks it.
            if (col, band, edge) == (2, 3, 'S'):
                side = .12*depth  # Six-storey lot 7, Madison and Michigan
            span = depth if vertical else width

            def strip(start, stop):
                if edge == 'W':
                    return (0,start,side,stop)
                if edge == 'E':
                    return (width-side,start,width,stop)
                if edge == 'N':
                    return (start,0,stop,side)
                return (start,depth-side,stop,depth)

            occupied = []
            for _, parcel in parcels:
                if parcel.intersects(box(*strip(0,span))):
                    x1,y1,x2,y2 = parcel.bounds
                    occupied.append((y1,y2) if vertical else (x1,x2))
            gaps = []
            start = 0
            for lo,hi in sorted(occupied):
                if lo > start:
                    gaps.append((start,lo))
                start = max(start,hi)
            gaps.append((start,span))
            stop = 0
            for i, bay in enumerate(wall[edge].split()):
                end, floors, *tenant = bay.split(':')
                start, stop = stop, span*int(end)/100
                if not start < stop <= span+.001:
                    raise ValueError(f'{locator} Bad subdivision {bay}')
                stories = int(floors)
                if not stories:
                    continue
                # Ignore fragments too narrow for an entrance and two piers.
                for j,(a,b) in enumerate(gaps):
                    lo,hi = max(a,start), min(b,stop)
                    if hi-lo < 4.6:
                        continue
                    key = tenant[0] if tenant else f'front_{col}_{band}_{edge.lower()}_{i}_{j}'
                    style = ('brick','stone','brick','stone','mansard')[(col+band+i+j)%5]
                    if stories < 4:
                        style = 'brick'
                    entry = entries[key] if tenant else survey.pop(key)
                    if not tenant:
                        style = entry['style'] or style
                    if key in ('rose', 'dairy_kitchen', 'boston', 'stein'):
                        style = 'stone'
                    sources = []
                    lines = [locator]
                    if entry.get('note'):
                        lines.append(entry['note']+'.')
                    for evidence, source in EVIDENCE.items():
                        if entry.get(evidence):
                            lines.append(entry[evidence]+'.')
                            sources.append(source)
                    if key in ('beach', 'front_2_0_n_1_1'):
                        sources.extend(['tribune_1872_wabash_water', 'lakeside_1875_wholesale_grocers'])
                        lines.append('The Tribune reported a change of frontage to Wabash on March 10, 1872. '
                                     'The 1875 directory places two grocers in the same range (p. 1200).')
                    if key == 'beach':
                        sources.extend([EVIDENCE['industrial'], EVIDENCE['lakeside']])
                        lines.append('Industrial Chicago p. 127 describes a four-storey brick building on lots 1–3, returning to 45 South Water. See Lakeside 1892, leaves 86 and 885.')
                    if key == 'rose':
                        sources.append(EVIDENCE['authentic_1893'])
                        lines.append('The guide gives seven storeys and 65 feet at the corner. The Authentic Guide places Rawson at 70–74 Dearborn.')
                    if key == 'stein':
                        sources.extend([EVIDENCE['booksellers'], EVIDENCE['boyce_block']])
                        lines.append('The Boyce corner continues east along Madison. The 1872 view supplies the window groups, with later roof ornament uncertain.')
                    if key in ('dairy_kitchen', 'boston'):
                        sources.append(EVIDENCE['dore'])
                        lines.append('The 1893 Dore photograph shows both buildings. The demolition notice belongs to a later state of the street.')
                    lines.append('Street position, height and facade are approximate. July occupancy is uncertain.')
                    # Rand McNally pp. 22, 30 and 148.
                    # Rawson at 70–74 Dearborn includes both survey divisions
                    # (p. 148). It is unrelated to the Rawson address on State.
                    feet = {'rose': 65, 'front_-1_2_e_1_0': 65, 'pettibone': 140, 'front_0_6_n_4_1': 60, 'stevens': 75}.get(key)
                    height = feet*FT if feet else stories*3.73+1
                    bounds = strip(lo, hi)
                    if key == 'front_2_0_e_6_1':
                        # Continue the Lake Street corner up Michigan to 63.
                        corner = next(r for r in records if r['key'] == 'mccormick_lake')
                        x, end, _, _ = _lots(corner, width, depth)
                        bounds = (x, lo, width, end)
                        height = float(corner['height_ft'])*FT
                    elif key == 'beach':
                        # First two lots on Wabash. No. 45 extends the
                        # warehouse across the third on South Water.
                        bounds = (0, lo, .12*width, hi)
                    elif key == 'front_2_0_n_1_1':
                        bounds = (.12*width, 0, hi, .47*depth)
                    elif key == 'front_2_3_e_7_0':
                        # Leave the numbered doors west of the corner,
                        # including no. 5 a fifth of the way along lot 7.
                        bounds = (.94*width, lo, width, hi)
                    elif key == 'front_1_7_s_1_1':
                        bounds = (lo, depth-58*FT, hi, depth)
                    elif key in ('rose', 'front_-1_2_e_1_0'):
                        # The short side is on Randolph. Keep both addresses
                        # on the same narrow lot instead of a full 22 m strip.
                        bounds = (width-20.1*FT, lo, width, hi)
                    add(key, bounds, entry['label'], stories, height, style, ' '.join(lines),
                        entry.get('guide',''), False, sources)
                    if not tenant:
                        out[-1]['profile'] = entry['profile']
    if survey:
        raise ValueError(f'Unplaced survey entries: {sorted(survey)}')
    used = {r['id'].removeprefix('downtown_1893_') for r in out}
    if len(used)!=len(out) or entries.keys()-used:
        raise ValueError(f'Missing or duplicated frontage readings: {entries.keys()-used}')
    return out
