#!/usr/bin/env python3
"""Read the 1895 Sanborn plan round Jackson Park into the fair's frame.

T-4620. The neighbourhood round the 1893 fair was drawn from single avenue
faces. This reader takes the Library of Congress scans of Sanborn's Chicago
volume 16 (1895), sheets 4-10, 19-22, 27-32, 39-46 and 53-60, and writes

  * every tinted building outline (yellow is frame, pink is brick) as a
    rectangle in the fair's local metres, and
  * the streets the plan draws that the scene's street layer lacked.

Each sheet is fitted to the scene by the street centrelines named in SHEETS:
the pixel column or row of a street on the scan is tied to the same street in
the scene's own street layer, and positions between two such streets are
interpolated. Sizes use the plan's printed scale (50 ft to the inch, about
0.133 m to a pixel at the 3,200 pixel reading height).

This is a machine reading by colour. It gives position, size and wall
material. It does not read the storey figures, the street numbers or the
names lettered on the plan, and it is two years later than the fair.

The scans are fetched on demand and never committed. The committed output is
data/traces/fairgrounds/1893/sanborn-1895-plan.json; the gate does not run
this reader (it needs the network), it only checks what the output feeds.
"""
import argparse
import json
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TRACES = ROOT / 'data/traces/fairgrounds/1893'
OUTPUT = TRACES / 'sanborn-1895-plan.json'
READINGS = ROOT / 'docs/RESEARCH/worlds-fairs/1893/terrain/period_context.geojson'
SCAN = ('https://tile.loc.gov/image-services/iiif/service:gmd:gmd410m:g4104m:g4104cm:'
        'g01790189516:01790_16_1895-{:04d}/full/,3200/0/default.jpg')
SCALE = .1332        # metres to a pixel at this reading height
ROTATED = {19, 20, 21, 22}   # bound with east at the top of the page

# sheet: (row, [(pixel x, street or easting)], [(pixel y, street or northing)])
# A pixel off the page ties the sheet to a street drawn on its neighbour.
SHEETS = {
    4: ('a', [(301.5, 'cottage_grove')], [(89, '57th_st'), (1613, '58th_st_west'), (3133, '59th_st')]),
    5: ('a', [(1794, 'ellis_north')], [(73, '57th_st'), (1599, '58th_st_west'), (3124, '59th_st')]),
    7: ('a', [(1042, 'woodlawn_north'), (2054, 'kimbark_north')],
        [(100, '57th_st'), (1625, '58th_st_east'), (3151, '59th_st')]),
    8: ('a', [(76, 'kimbark_north'), (1081, 'monroe_north'), (2093, 'madison_north')],
        [(100, '57th_st'), (1623, '58th_st_east'), (3149, '59th_st')]),
    9: ('a', [(248.5, 'madison_north'), (1079, 'washington_north')], [(62, '57th_st'), (3118, '59th_st')]),
    10: ('a', [(1821, 'stony_island')], [(95, '57th_st'), (3110, '59th_st')]),
    19: ('b', [(25, 'cottage_grove'), (3058, 'ellis_south')], [(319, '60th_st'), (1841, '61st_st_west')]),
    20: ('b', [(75, 'ellis_south'), (3185, 'woodlawn_south')], [(319, '60th_st'), (1841, '61st_st_west')]),
    21: ('b', [(75, 'woodlawn_south'), (1093, 'sheridan_south'), (2106, 'oglesby_south'), (3122, 'madison_south')],
         [(274, '60th_st'), (1820, '61st_st_west')]),
    22: ('b', [(77, 'madison_south'), (3120, 'stony_island')], [(145, '60th_st'), (2026, '61st_st_east')]),
    27: ('c', [(44, 'cottage_grove'), (3065, 'ellis_south')],
         [(70, '61st_st_west'), (1597, '62nd_st_west'), (3127, '63rd_st')]),
    28: ('c', [(-1933, 'cottage_grove'), (1088, 'ellis_south'), (4121, 'woodlawn_south')],
         [(64, '61st_st_west'), (1576, '62nd_st_west'), (3108, '63rd_st')]),
    29: ('c', [(-937, 'ellis_south'), (2060, 'woodlawn_south')],
         [(62, '61st_st_west'), (1572, '62nd_st_west'), (3104, '63rd_st')]),
    30: ('c', [(91, 'woodlawn_south'), (1065, 'sheridan_south'), (2043, 'oglesby_south')],
         [(76, '61st_st_west'), (1603, '62nd_st_west'), (3135, '63rd_st')]),
    31: ('c', [(80, 'oglesby_south'), (1118, 'madison_south')],
         [(75, '61st_st_west'), (1596, '62nd_st_west'), (3128, '63rd_st')]),
    32: ('c', [(2060, 'stony_island')], [(245.5, '61st_st_east'), (1022, '62nd_st_east'), (2890, '63rd_st')]),
    39: ('d', [(1099, 'cottage_grove')], [(113, '63rd_st'), (3131, '65th_st_west')]),
    40: ('d', [(-568, 'cottage_grove'), (2793, 'ellis_south')], [(107, '63rd_st'), (3125, '65th_st_west')]),
    41: ('d', [(-2341.5, 'cottage_grove'), (1019.5, 'ellis_south'), (3611, 'woodlawn_south')],
         [(110, '63rd_st'), (3128, '65th_st_west')]),
    42: ('d', [(-531.5, 'ellis_south'), (2095, 'woodlawn_south')], [(110, '63rd_st'), (3128, '65th_st_west')]),
    43: ('d', [(941, 'woodlawn_south'), (1904, 'sheridan_south')],
         [(110, '63rd_st'), (1597, '64th_st_west'), (3128, '65th_st_west')]),
    44: ('d', [(118, 'sheridan_south'), (1084, 'oglesby_south'), (2050, 'madison_south')],
         [(110, '63rd_st'), (1585, '64th_st_west'), (3128, '65th_st_west')]),
    45: ('d', [(347, 'madison_south'), (1923, 3990.)],
         [(110, '63rd_st'), (1635, '64th_st_east'), (3139, 'jackson_park_terrace')]),
    46: ('d', [(319, 3990.), (1860, 'stony_island')],
         [(110, '63rd_st'), (1603, '64th_st_east'), (3123, 'jackson_park_terrace')]),
    53: ('e', [(1876, 'cottage_grove')], [(100, '65th_st_west'), (1610.5, '66th_st_west'), (3123, '67th_st_west')]),
    54: ('e', [(315.5, 'cottage_grove'), (6353.5, 'woodlawn_south')],
         [(100, '65th_st_west'), (1610, '66th_st_west'), (3120, '67th_st_west')]),
    55: ('e', [(-1419, 'cottage_grove'), (4619, 'woodlawn_south')],
         [(84, '65th_st_west'), (1611, '66th_st_west'), (3120, '67th_st_west')]),
    56: ('e', [(-3226, 'cottage_grove'), (2812, 'woodlawn_south')],
         [(75, '65th_st_west'), (1608, '66th_st_west'), (3118, '67th_st_west')]),
    57: ('e', [(961, 'woodlawn_south'), (1926, 'sheridan_south')],
         [(88, '65th_st_west'), (1605, '66th_st_west'), (3117, '67th_st_west')]),
    58: ('e', [(197.5, 'sheridan_south'), (1180, 'oglesby_south')],
         [(88, '65th_st_west'), (1605, '66th_st_west'), (3120, '67th_st_west')]),
    59: ('e', [(1831.5, 3993.), (3379.5, 'stony_island')],
         [(114, 'jackson_park_terrace'), (856, 'woodlawn_terrace'), (1595, -12421.), (3123, -12630.)]),
    60: ('e', [(305, 3993.), (1853, 'stony_island')],
         [(114.5, 'jackson_park_terrace'), (856, 'woodlawn_terrace'), (1595, -12421.), (3116, -12630.)]),
}
MID_N = dict(a=-10805, b=-11313, c=-11620, d=-12020, e=-12425)

# Streets the plan draws and the scene lacked: id, name, [(sheet, x, y), ...].
STREETS = [
    ('jackson_north', 'Jackson Avenue north of the Midway', [(4, 1062, 89), (4, 1062, 3133)]),
    ('drexel_north', 'Drexel Avenue north of the Midway', [(4, 1803.5, 89), (4, 1803.5, 3133)]),
    ('ingleside_north', 'Ingleside Avenue north of the Midway', [(5, 1046, 73), (5, 1046, 3124)]),
    ('lexington_north', 'Lexington Avenue north of the Midway', [(7, 37, 100), (7, 37, 3151)]),
    ('jefferson_north', 'Jefferson Avenue (Rosalie Court)', [(9, 1840.5, 62), (9, 1840.5, 2600)]),
    ('drexel_60th', 'Drexel Avenue south of the Midway', [(19, 1034, 319), (19, 1034, 1841), (27, 1049, 1597), (27, 1049, 3127)]),
    ('ingleside_60th', 'Ingleside Avenue south of the Midway', [(19, 2043, 319), (19, 2043, 1841), (27, 2056, 1597), (27, 2056, 3127)]),
    ('greenwood_60th', 'Greenwood Avenue south of the Midway', [(20, 1092, 319), (20, 1092, 1841), (28, 2101, 1576), (28, 2101, 3108)]),
    ('lexington_60th', 'Lexington Avenue south of the Midway', [(20, 2101, 319), (20, 2101, 1841), (29, 1049, 1572), (29, 1049, 3104)]),
    ('jefferson_60th', 'Jefferson Avenue south of the Midway', [(22, 2128, 145), (22, 2128, 2026)]),
    ('washington_61st', 'Washington Avenue south of 61st Street', [(32, 410, 245.5), (32, 410, 1022)]),
    ('jefferson_61st', 'Jefferson Avenue south of 61st Street', [(32, 1244, 245.5), (32, 1244, 1022)]),
    ('jackson_63rd', 'Jackson Avenue south of 63rd Street', [(39, 1855, 113), (39, 1855, 1621)]),
    ('64th_st_far_west', '64th Street west of Ingleside Avenue', [(39, 1099, 1621), (39, 1855, 1621), (40, 1269, 1599), (40, 2038, 1599)]),
    ('drexel_63rd', 'Drexel Avenue south of 63rd Street', [(40, 1269, 107), (40, 1269, 3125)]),
    ('ingleside_63rd', 'Ingleside Avenue south of 63rd Street', [(40, 2038, 107), (40, 2038, 3125)]),
    ('greenwood_63rd', 'Greenwood Avenue south of 63rd Street', [(41, 1818, 110), (41, 1818, 2250)]),
    ('lexington_63rd', 'Lexington Avenue south of 63rd Street', [(42, 1462, 110), (42, 1462, 1040)]),
    ('64th_st_greenwood', '64th Street west of Woodlawn Avenue', [(42, 267, 1040), (42, 2095, 1040)]),
    ('lexington_diagonal', 'Lexington Avenue south of 64th Street', [(42, 1414, 1109), (42, 643, 3037)]),
    ('minerva_diagonal', 'Minerva Avenue south of 64th Street', [(42, 2085, 1120), (42, 1300, 3037)]),
    ('washington_63rd', 'Washington Avenue south of 63rd Street', [(45, 1923, 110), (45, 1923, 3139)]),
    ('jefferson_63rd', 'Jefferson Avenue south of 63rd Street', [(46, 863, 110), (46, 863, 3123)]),
    ('jackson_65th', 'Jackson Avenue south of 65th Street', [(54, 1066, 100), (54, 1066, 3120)]),
    ('drexel_65th', 'Drexel Avenue south of 65th Street', [(54, 1822, 100), (54, 1822, 3120)]),
    ('ingleside_65th', 'Ingleside Avenue south of 65th Street', [(55, 850, 84), (55, 850, 3120)]),
    ('ellis_65th', 'Ellis Avenue south of 65th Street', [(55, 1601, 84), (55, 1601, 3120)]),
    ('greenwood_65th', 'Greenwood Avenue south of 65th Street', [(56, 547, 75), (56, 547, 3118)]),
    ('lexington_65th', 'Lexington Avenue south of 65th Street', [(56, 1302.5, 75), (56, 1302.5, 3118)]),
    ('minerva_65th', 'Minerva Avenue south of 65th Street', [(57, 206.5, 88), (57, 206.5, 3117)]),
    ('washington_65th', 'Washington Avenue south of Jackson Park Terrace', [(59, 1831.5, 114), (59, 1831.5, 3123)]),
    ('66th_st_east', '66th Street east of the Illinois Central', [(60, -1050, 1595), (60, 1853, 1595)]),
    ('66th_pl_east', '66th Place', [(60, -1150, 2362), (60, 1853, 2362)]),
    ('67th_st_east', '67th Street east of the Illinois Central', [(60, -1250, 3116), (60, 1853, 3116)]),
]

# Not standing in July 1893, by the plan's own lettering: sheet, x0, y0, x1, y1.
LATER = [
    (27, 1100, 1650, 2121, 3200, 'Shooting the Chutes, opened 1894'),
    (32, 300, 1100, 2121, 2760, 'Coliseum of 1895 and the fireworks amphitheatre'),
]


def routes():
    out = {}
    for path in (READINGS, TRACES / 'streets.geojson'):
        for f in json.loads(path.read_text())['features']:
            if f['geometry']['type'] == 'LineString' and f['properties']['id'] not in {s[0] for s in STREETS}:
                out[f['properties']['id']] = f['geometry']['coordinates']
    return out


def at(line, axis, value):
    """Coordinate of a street where it crosses a northing (axis 1) or easting (axis 0)."""
    import numpy as np
    pts = sorted(line, key=lambda p: p[axis])
    return float(np.interp(value, [p[axis] for p in pts], [p[1-axis] for p in pts]))


def ladder(anchors, sign):
    """Pixels to metres through the tie streets, at the printed scale beyond them."""
    anchors = sorted(anchors)
    def f(p):
        if p <= anchors[0][0] or len(anchors) == 1:
            return anchors[0][1] + sign*(p-anchors[0][0])*SCALE
        if p >= anchors[-1][0]:
            return anchors[-1][1] + sign*(p-anchors[-1][0])*SCALE
        for (p0, v0), (p1, v1) in zip(anchors, anchors[1:]):
            if p <= p1:
                return v0 + (v1-v0)*(p-p0)/(p1-p0)
    return f


def fit(sheet, lines, width):
    row, xs, ys = SHEETS[sheet]
    east = ladder([(p, v if isinstance(v, float) else at(lines[v], 1, MID_N[row])) for p, v in xs], 1)
    mid = east(width/2)
    north = ladder([(p, v if isinstance(v, float) else at(lines[v], 0, mid)) for p, v in ys], -1)
    return east, north


def load(sheet, cache):
    import numpy as np
    from PIL import Image
    path = cache / f's{sheet:02d}.jpg'
    if not path.exists():
        request = urllib.request.Request(SCAN.format(sheet), headers={'User-Agent': 'sanborn-reader'})
        path.write_bytes(urllib.request.urlopen(request, timeout=120).read())
    a = np.asarray(Image.open(path).convert('RGB'))
    return np.rot90(a, -1) if sheet in ROTATED else a


def outlines(a):
    """Tinted buildings as (material, centre x, centre y, long, short, angle, area)."""
    import numpy as np
    from scipy import ndimage as ndi
    from shapely.geometry import MultiPoint
    im = a.astype(np.int16)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    yellow = (r > 185) & (g-b >= 22) & (r-g > -6) & (r-g < 28)
    pink = (r > 190) & (r-g >= 17) & (g-b <= 12) & ~yellow
    h, w = yellow.shape
    for material, mask in (('brick', pink), ('frame', yellow)):
        mask = ndi.binary_closing(ndi.binary_opening(mask, np.ones((3, 3))), np.ones((7, 7)))
        labels, count = ndi.label(mask)
        for i, box in enumerate(ndi.find_objects(labels), 1):
            part = labels[box] == i
            area = int(part.sum())
            y0, x0 = box[0].start, box[1].start
            if area < 900 or x0 < 6 or y0 < 6 or box[1].stop > w-6 or box[0].stop > h-6:
                continue
            edge = part & ~ndi.binary_erosion(part)
            yy, xx = np.nonzero(edge)
            rect = MultiPoint(list(zip((xx+x0).tolist(), (yy+y0).tolist()))).minimum_rotated_rectangle
            c = list(rect.exterior.coords)
            (ax, ay), (bx, by), (cx, cy) = c[0], c[1], c[2]
            s1, s2 = np.hypot(bx-ax, by-ay), np.hypot(cx-bx, cy-by)
            if min(s1, s2) < 22:      # under about 3 m: a fence, shed wall or lettering
                continue
            # A T or L plan fills part of its rectangle. Keep the area true.
            k = min(1, max(.6, (area/(s1*s2))**.5 + .04))
            angle = np.degrees(np.arctan2(by-ay, bx-ax)) if s1 >= s2 else np.degrees(np.arctan2(cy-by, cx-bx))
            yield (material, rect.centroid.x, rect.centroid.y, max(s1, s2)*k, min(s1, s2)*k, angle % 180, area)


def main():
    cli = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    cli.add_argument('--cache', type=Path, default=Path(tempfile.gettempdir()) / 'sanborn')
    cli.add_argument('--output', type=Path, default=OUTPUT)
    args = cli.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    lines = routes()
    fits, rows, counts = {}, [], {}
    for sheet in SHEETS:
        a = load(sheet, args.cache)
        east, north = fits[sheet] = fit(sheet, lines, a.shape[1])
        counts[sheet] = 0
        for material, x, y, long, short, angle, area in outlines(a):
            if any(s == sheet and x0 <= x <= x1 and y0 <= y <= y1 for s, x0, y0, x1, y1, _ in LATER):
                continue
            # Image y runs south, so a pixel angle turns the other way on the ground.
            rows.append([sheet, round(east(x), 1), round(north(y), 1), round(long*SCALE, 1),
                         round(short*SCALE, 1), round((-angle) % 180, 1), material[0]])
            counts[sheet] += 1
    streets = []
    for ident, name, points in STREETS:
        streets.append(dict(id=ident, name=name,
                            points=[[round(fits[s][0](x), 1), round(fits[s][1](y), 1)] for s, x, y in points]))
    doc = dict(
        id='sanborn_1895_plan_round_jackson_park',
        source_ids=['sanborn_1895_woodlawn_volume16'],
        confidence='inferred',
        ticket='T-4620',
        note=('Machine reading by tint of the Library of Congress scans of Sanborn, Chicago, volume 16 '
              '(1895). Position, size and wall material only. Storeys, street numbers and names were not '
              'read. The plan is two years later than the fair. Written by tools/read_sanborn_fair_1895.py.'),
        frame='local east and north metres of the 1893 fair scene',
        scale_m_per_pixel=SCALE,
        later=[dict(sheet=s, reason=reason) for s, *_, reason in LATER],
        sheets={str(k): counts[k] for k in SHEETS},
        street_columns=['id', 'name', 'points'],
        streets=streets,
        columns=['sheet', 'e', 'n', 'long_m', 'short_m', 'long_axis_deg_from_east', 'material'],
        rows=sorted(rows),
    )
    lines_out = json.dumps({k: v for k, v in doc.items() if k not in ('rows', 'streets')}, indent=2)[:-2]
    text = (lines_out + ',\n  "streets": [\n' + ',\n'.join('    '+json.dumps(s) for s in streets) + '\n  ],\n'
            + '  "rows": [\n' + ',\n'.join('    '+json.dumps(r) for r in doc['rows']) + '\n  ]\n}\n')
    json.loads(text)
    args.output.write_text(text)
    print(f'{len(rows)} outlines on {len(SHEETS)} sheets, {len(streets)} streets')


if __name__ == '__main__':
    main()
