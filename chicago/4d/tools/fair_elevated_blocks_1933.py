"""USGS block coverage, State Street and Wabash Avenue in the 1933 model.

The eastern edge of the Englewood quadrangle runs through these blocks.
Use the adjoining Jackson Park sheet from the neatline east. Both scans
use the same 4 m warp and row origin as fair_mainland_1933.py.
"""
import json
from pathlib import Path

import numpy as np
from shapely import intersects_xy
from shapely.geometry import LineString, box
from shapely.ops import unary_union

from fair_elevated_streets_1933 import CROSSINGS

SOURCE = "usgs_englewood_1929"
TRACE = Path(__file__).resolve().parents[1] / "data/traces/century_progress_1933"
WEST = TRACE / "elevated_blocks_ink.json"
# Column 82 begins the existing mainland study. Stop two cells inside
# the terrain boundary and keep the first study's partition intact.
START, END = 8, 82
STATIONS = {"12", "18", "22", "26", "29", "31", "35", "39"}


def extract(englewood, jackson):
    """Read the warped 1929 GeoPDFs. Reproduction steps in ELEVATED-BLOCKS.md."""
    from PIL import Image
    crop = json.loads((TRACE / "south_side.json").read_text())["crop_y"]
    sheets = []
    for path in (englewood, jackson):
        image = Image.open(path)
        if image.size != (728, 1451):
            raise ValueError("Expected the common 4 m USGS warp")
        sheets.append(np.asarray(image.convert("RGB"))[crop:, :END].max(axis=2) < 88)
    rows = []
    for y in range(47, 1337):
        seam = round(71 - y * .0077)
        row = np.r_[sheets[0][y, :seam], sheets[1][y, seam:]]
        row[:START] = False
        # The rail fan west of State Street narrows to the south.
        # Exclude the yards and leave the cross-rail corridor at 16th.
        if y < 258:
            row[:19] = False
        if 280 <= y <= 298:
            row[:] = False
        edges = np.flatnonzero(np.diff(np.r_[False, row, False]))
        if len(edges):
            rows.append(json.dumps([y, *edges.tolist()], separators=(',', ':')))
    sources = json.dumps([SOURCE, "usgs_jackson_park_quadrangle_1929"])
    WEST.write_text('{"source_ids":' + sources + ', "rows":[\n' + ',\n'.join(rows) + '\n]}\n')


def viaduct():
    stops = [(e, n) for key, _, _, e, n, _ in CROSSINGS if key in STATIONS]
    axis = [(stops[0][0], -1960)]
    for e, n in stops:
        axis.extend([(e, n + 55), (e, n - 55)])
    axis.append((stops[-1][0], -7140))
    return LineString(axis), [box(e-20, n-60, e+20, n+5) for e, n in stops]


def extend(free, project, obstacles):
    """Keep the elevated, station stairs, street edges and sidewalks open."""
    x0, y0, step = project
    strip = free[:, :END]
    if strip.any():
        raise ValueError("Overlapping South Side surveys")
    for y, *runs in json.loads(WEST.read_text())["rows"]:
        for a, b in zip(runs[::2], runs[1::2]):
            strip[y, a:b] = True
    axis, stations = viaduct()
    area = box(800, -7140, 1120, -1960)
    protected = unary_union([axis.buffer(13), *stations,
                             obstacles.intersection(area).buffer(1.1)])
    y, x = np.nonzero(strip)
    strip[y, x] &= ~intersects_xy(protected.buffer(2.9), x0 + step*x, y0 - step*y)


def profiles(earlier):
    """Sample scale and finish, never the sites, from the 1904 context."""
    templates = {k: [] for k in range(4)}
    styles = {"dwelling_masonry": 0, "house_row": 1, "shops_block": 2, "business_block": 3}
    for e, n, _, _, _, height, _, _, material, tone, _, source, rule, *_ in earlier["buildings"]:
        if not (800 <= e < 1105 and -7110 < n < -1960):
            continue
        if earlier["enums"]["src"][source] != "project":
            continue
        style = styles.get(earlier["enums"]["rule"][rule])
        kind = earlier["enums"]["material"][material]
        if style is None or kind == "frame":
            continue
        palette = earlier["palette"][kind]
        templates[style].append((height, palette[tone % len(palette)]))
    if not all(templates.values()):
        raise ValueError("Missing 1904 South Side scale references")
    return templates


if __name__ == "__main__":
    import sys
    extract(*sys.argv[1:])
